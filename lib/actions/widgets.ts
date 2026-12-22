"use server";

import { after } from "next/server";
import { z } from "zod";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, widgets, type WidgetLayoutItem } from "@/lib/db";
import { enqueueCloudinaryCleanup, runCleanupJobs } from "@/lib/cloudinary-cleanup";
import { requireViewerContext } from "@/lib/workspace";
import { knownWidgetsOnly, KNOWN_WIDGET_TYPES } from "@/components/canvas/widget-registry";
import { canWriteWidgets } from "@/lib/permissions";
import { checkDragRateLimit, checkRateLimit } from "@/lib/rate-limit";
import { extractMentionIds } from "@/lib/mentions";
import { notifyNewMentions, widgetHref } from "@/lib/notifications";
import { MAX_SPAN, clampSpan, defaultSpan, nextPosition, storedSpan } from "@/lib/grid/widget-grid";

const MAX_WIDGETS_PER_WORKSPACE = 64;

const idSchema = z.string().min(1);

const createSchema = z.object({
  id: idSchema,
  type: z.string().min(1),
  data: z.record(z.string(), z.unknown()).optional(),
});

function rowToItem(row: {
  id: string;
  type: string;
  position: number;
  colSpan: number;
  rowSpan: number;
  hidden: boolean;
  data: unknown;
}): WidgetLayoutItem {
  return {
    id: row.id,
    type: row.type,
    position: row.position,
    hidden: row.hidden,
    ...storedSpan(row.type, row.colSpan, row.rowSpan),
    data: (row.data as Record<string, unknown> | null) ?? undefined,
  };
}

/** A widget write that matches no row means the widget isn't there (deleted
 *  in another tab, or never created because its own create call failed). That
 *  used to return success, so the client kept editing against a row the server
 *  never had and the work vanished on the next reload with no error anywhere.
 *  Reporting it lets the caller retry and, failing that, surface it. */
const MISSING_WIDGET_ERROR = "That widget no longer exists — reload to get back in sync.";

/** The grid belongs to the WORKSPACE, not to whoever created each widget:
 *  galleries and doc projects were already org-scoped, and a member who can see
 *  the workspace should see the same grid as everyone else in it. Every mutation
 *  below checks `canWriteWidgets` explicitly. A stray id from another org
 *  simply matches zero rows. */
function widgetWhere(id: string, organizationId: string) {
  return and(eq(widgets.id, id), eq(widgets.organizationId, organizationId));
}

const READ_ONLY_ERROR = "You have view-only access to this workspace.";

/** This workspace's widgets in grid order, hidden ones included (the dock
 *  needs them). Types that no longer exist are filtered out. */
export async function getMyWidgetLayout(): Promise<WidgetLayoutItem[]> {
  const viewer = await requireViewerContext();

  const rows = await db
    .select()
    .from(widgets)
    .where(eq(widgets.organizationId, viewer.organizationId))
    .orderBy(asc(widgets.position), asc(widgets.id));

  return knownWidgetsOnly(rows.map(rowToItem));
}

/** One widget by id, scoped to the viewer's workspace.
 *
 *  The code editor opens in its own browser window, so it loads server-side from
 *  the route rather than inheriting anything from the grid — a window opened
 *  directly by URL has no grid to inherit from. Returns undefined for an id
 *  from another workspace, which the route turns into a 404. */
export async function getWidgetById(id: string): Promise<WidgetLayoutItem | undefined> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return undefined;

  const viewer = await requireViewerContext();
  const [row] = await db
    .select()
    .from(widgets)
    .where(widgetWhere(parsedId.data, viewer.organizationId))
    .limit(1);

  return row ? rowToItem(row) : undefined;
}

export async function createWidgetAction(input: z.infer<typeof createSchema>): Promise<{ error?: string }> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid widget." };
  if (!KNOWN_WIDGET_TYPES.has(parsed.data.type)) return { error: "Unknown widget type." };

  const viewer = await requireViewerContext();
  if (!canWriteWidgets(viewer.role)) return { error: READ_ONLY_ERROR };
  const rateLimit = await checkRateLimit(`create-widget:${viewer.userId}`);
  if (!rateLimit.success) return { error: rateLimit.error };

  const existing = await db
    .select({ position: widgets.position })
    .from(widgets)
    .where(eq(widgets.organizationId, viewer.organizationId));
  if (existing.length >= MAX_WIDGETS_PER_WORKSPACE) {
    return { error: "This workspace has reached its widget limit." };
  }

  // Size and place are decided here, from the type — the client only says what
  // it wants to add.
  const span = defaultSpan(parsed.data.type);
  await db.insert(widgets).values({
    id: parsed.data.id,
    organizationId: viewer.organizationId,
    userId: viewer.userId,
    type: parsed.data.type,
    position: nextPosition(existing.map((row) => row.position)),
    colSpan: span.colSpan,
    rowSpan: span.rowSpan,
    hidden: false,
    data: parsed.data.data ?? null,
  });

  return {};
}

const orderSchema = z.object({
  ids: z.array(idSchema).min(1).max(MAX_WIDGETS_PER_WORKSPACE),
});

/** Persists a new grid order: the ids, first to last. One statement, so a
 *  reorder is never half-applied; ids that are not in this workspace match
 *  nothing and change nothing. Idempotent — sending the same order twice is a
 *  no-op. */
export async function reorderWidgetsAction(input: z.infer<typeof orderSchema>): Promise<{ error?: string }> {
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid order." };

  const viewer = await requireViewerContext();
  if (!canWriteWidgets(viewer.role)) return { error: READ_ONLY_ERROR };
  const rateLimit = await checkDragRateLimit(`reorder-widgets:${viewer.userId}`);
  if (!rateLimit.success) return { error: rateLimit.error };

  const ids = [...new Set(parsed.data.ids)];
  const cases = ids.map((id, index) => sql`WHEN ${id} THEN ${index}`);
  await db
    .update(widgets)
    .set({
      position: sql`(CASE ${widgets.id} ${sql.join(cases, sql` `)} END)::int`,
      updatedAt: new Date(),
    })
    .where(and(eq(widgets.organizationId, viewer.organizationId), inArray(widgets.id, ids)));

  return {};
}

const spanSchema = z.object({
  id: idSchema,
  colSpan: z.number().int().min(1).max(MAX_SPAN),
  rowSpan: z.number().int().min(1).max(MAX_SPAN),
});

export async function updateWidgetSpanAction(input: z.infer<typeof spanSchema>): Promise<{ error?: string }> {
  const parsed = spanSchema.safeParse(input);
  if (!parsed.success) return { error: "Invalid size." };

  const viewer = await requireViewerContext();
  if (!canWriteWidgets(viewer.role)) return { error: READ_ONLY_ERROR };
  const rateLimit = await checkDragRateLimit(`update-widget-span:${viewer.userId}`);
  if (!rateLimit.success) return { error: rateLimit.error };

  // The type decides the limits, and it comes from the row (scoped to this
  // workspace), never from the client.
  const [row] = await db
    .select({ type: widgets.type })
    .from(widgets)
    .where(widgetWhere(parsed.data.id, viewer.organizationId))
    .limit(1);
  if (!row) return { error: MISSING_WIDGET_ERROR };

  const span = clampSpan(row.type, { colSpan: parsed.data.colSpan, rowSpan: parsed.data.rowSpan });
  const updated = await db
    .update(widgets)
    .set({ colSpan: span.colSpan, rowSpan: span.rowSpan, updatedAt: new Date() })
    .where(widgetWhere(parsed.data.id, viewer.organizationId))
    .returning({ id: widgets.id });
  if (updated.length === 0) return { error: MISSING_WIDGET_ERROR };

  return {};
}

export async function updateWidgetDataAction(id: string, data: Record<string, unknown>): Promise<{ error?: string }> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { error: "Invalid widget id." };

  const viewer = await requireViewerContext();
  if (!canWriteWidgets(viewer.role)) return { error: READ_ONLY_ERROR };
  const rateLimit = await checkDragRateLimit(`update-widget-data:${viewer.userId}`);
  if (!rateLimit.success) return { error: rateLimit.error };

  // Mentions only live in a note's `content`. The previous value is read only
  // when the incoming one mentions anyone, so the common keystroke save costs
  // no extra query. Racing saves can both see a mention as "new" — the dedupe
  // key collapses them, so that is a wasted insert, never a duplicate.
  const nextContent = data.content;
  const prev =
    extractMentionIds(nextContent).length > 0
      ? (
          await db
            .select({ type: widgets.type, data: widgets.data })
            .from(widgets)
            .where(widgetWhere(parsedId.data, viewer.organizationId))
            .limit(1)
        )[0]
      : undefined;

  const updated = await db
    .update(widgets)
    .set({ data, updatedAt: new Date() })
    .where(widgetWhere(parsedId.data, viewer.organizationId))
    .returning({ id: widgets.id });
  if (updated.length === 0) return { error: MISSING_WIDGET_ERROR };

  if (prev?.type === "markdown") {
    after(() =>
      notifyNewMentions({
        organizationId: viewer.organizationId,
        actorId: viewer.userId,
        sourceType: "widget",
        sourceId: parsedId.data,
        prev: prev.data?.content,
        next: nextContent,
        title: "a note",
        href: (slug) => widgetHref(slug, parsedId.data),
      }),
    );
  }

  return {};
}

export async function deleteWidgetAction(id: string): Promise<{ error?: string }> {
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) return { error: "Invalid widget id." };

  const viewer = await requireViewerContext();
  if (!canWriteWidgets(viewer.role)) return { error: READ_ONLY_ERROR };
  const rateLimit = await checkRateLimit(`delete-widget:${viewer.userId}`);
  if (!rateLimit.success) return { error: rateLimit.error };

  const [existing] = await db
    .select({ type: widgets.type, data: widgets.data })
    .from(widgets)
    .where(widgetWhere(parsedId.data, viewer.organizationId))
    .limit(1);
  if (!existing) return { error: MISSING_WIDGET_ERROR };

  await db.delete(widgets).where(widgetWhere(parsedId.data, viewer.organizationId));

  // A widget that owns an uploaded asset (a document today; anything else that
  // uploads later) records its Cloudinary public id in its own data. Deleting
  // only the row would leave the asset billable and reachable by URL forever,
  // so it goes through the same durable job + immediate best-effort pass the
  // gallery images use — the cron sweep is what actually guarantees delivery.
  const publicId = (existing.data as { cloudinaryPublicId?: unknown } | null)?.cloudinaryPublicId;
  if (typeof publicId === "string" && publicId) {
    const jobs = await enqueueCloudinaryCleanup([publicId]);
    after(() => runCleanupJobs(jobs));
  }

  return {};
}
