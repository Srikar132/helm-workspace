"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { BookmarkWidget } from "@/components/canvas/bookmark-widget";
import { CodeWidget } from "@/components/canvas/code-widget";
import { GalleryWidget } from "@/components/canvas/gallery-widget";
import { MediaWidget } from "@/components/canvas/media-widget";
import { ProjectDocWidget } from "@/components/canvas/project-doc-widget";
import { WidgetChromeProvider } from "@/components/canvas/widget-chrome-context";
import { widgetTitle, type WidgetContext } from "@/components/canvas/widget-registry";
import type { WidgetLayoutItem } from "@/lib/db";
import {
  cellsForPixels,
  clampSpan,
  isResizable,
  type CellSpan,
} from "@/lib/grid/widget-grid";

// Tiptap + its extensions is the heaviest single widget dependency and
// genuinely optional — not every workspace has a note on it.
const MarkdownWidget = dynamic(() => import("@/components/canvas/markdown-widget").then((m) => m.MarkdownWidget), {
  ssr: false,
});

function renderWidgetBody(item: WidgetLayoutItem, ctx: WidgetContext, canWrite: boolean) {
  const data = item.data;
  switch (item.type) {
    case "bookmark":
      return <BookmarkWidget id={item.id} canWrite={canWrite} widgetData={data} />;
    case "code":
      return <CodeWidget id={item.id} slug={ctx.slug} canWrite={canWrite} widgetData={data} />;
    case "gallery": {
      const galleryId = data?.galleryId;
      return (
        <GalleryWidget
          id={item.id}
          galleryId={typeof galleryId === "string" ? galleryId : undefined}
          slug={ctx.slug}
          canWrite={canWrite}
          initialPreview={typeof galleryId === "string" ? ctx.initialGalleryPreviews[galleryId] : undefined}
        />
      );
    }
    case "markdown":
      return <MarkdownWidget id={item.id} initialContent={data} canWrite={canWrite} slug={ctx.slug} />;
    case "media":
      return <MediaWidget id={item.id} data={data} canWrite={canWrite} />;
    case "project-doc": {
      const docProjectId = data?.docProjectId;
      return (
        <ProjectDocWidget
          id={item.id}
          docProjectId={typeof docProjectId === "string" ? docProjectId : undefined}
          slug={ctx.slug}
          canWrite={canWrite}
          initialSummary={typeof docProjectId === "string" ? ctx.initialProjectSummaries[docProjectId] : undefined}
        />
      );
    }
    default:
      return null;
  }
}

interface WidgetTileProps {
  item: WidgetLayoutItem;
  ctx: WidgetContext;
  /** Pixel size of one grid cell and the gap, for turning a drag into cells. */
  cell: number;
  gap: number;
  /** The grid's column count — a tile never spans more. */
  columns: number;
  onResize: (id: string, span: CellSpan) => void;
}

export function WidgetTile({ item, ctx, cell, gap, columns, onResize }: WidgetTileProps) {
  const { canWrite } = ctx;
  const sortable = useSortable({ id: item.id, disabled: !canWrite });
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = sortable;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [floatingToolbar, setFloatingToolbar] = useState<React.ReactNode | null>(null);
  const [preview, setPreview] = useState<CellSpan | null>(null);

  // Only a note owns a text caret; for everything else the body is live as is.
  const textEditing = item.type === "markdown";
  const resizable = canWrite && isResizable(item.type);
  const span = preview ?? { colSpan: Math.min(item.colSpan, columns), rowSpan: item.rowSpan };

  // A note is edited in place: focusing into it enters editing, clicking
  // anywhere outside (or Escape) leaves. Floating UI a widget portals to
  // <body> (the bubble menu, the `/` and `@` pickers) is still part of the
  // widget, so a press on it must not leave editing.
  useEffect(() => {
    if (!editing) return;
    function handlePointerDown(e: PointerEvent) {
      const target = e.target as Element | null;
      if (target?.closest?.("[data-widget-floating]")) return;
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setEditing(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setEditing(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [editing]);

  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    const root = rootRef.current;
    if (!root) return;
    const startRect = root.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    let latest: CellSpan = { colSpan: item.colSpan, rowSpan: item.rowSpan };
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);

    function onMove(ev: PointerEvent) {
      const next = clampSpan(item.type, {
        colSpan: Math.min(cellsForPixels(startRect.width + (ev.clientX - startX), cell, gap), columns),
        rowSpan: cellsForPixels(startRect.height + (ev.clientY - startY), cell, gap),
      });
      if (next.colSpan !== latest.colSpan || next.rowSpan !== latest.rowSpan) {
        latest = next;
        setPreview(next);
      }
    }
    function onUp() {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      setPreview(null);
      if (latest.colSpan !== item.colSpan || latest.rowSpan !== item.rowSpan) onResize(item.id, latest);
    }
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  }

  // Media has no background of its own (the image/video fills the tile).
  // Markdown keeps its user-customizable override.
  const cardBg = item.type === "media" ? undefined : (item.data?.bgColor as string | undefined);
  // A saved gallery reads as an app icon (photo stack + name), not a card.
  const chromeless = item.type === "gallery" && typeof item.data?.galleryId === "string";

  return (
    <div
      id={`widget-${item.id}`}
      ref={(node) => {
        rootRef.current = node;
        setNodeRef(node);
      }}
      title={widgetTitle(item.type)}
      style={{
        gridColumn: `span ${span.colSpan}`,
        gridRow: `span ${span.rowSpan}`,
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 30 : editing ? 10 : undefined,
      }}
      className={`group/tile relative min-h-0 min-w-0 ${isDragging ? "opacity-80" : ""}`}
      onFocusCapture={() => canWrite && textEditing && setEditing(true)}
      onClick={() => canWrite && textEditing && setEditing(true)}
    >
      <div
        style={cardBg ? { backgroundColor: cardBg } : undefined}
        className={`h-full w-full touch-manipulation ${chromeless ? "" : "widget-card-shell overflow-hidden"} ${
          editing && !chromeless ? "ring-1 ring-white/30" : ""
        }`}
      >
        <WidgetChromeProvider value={{ editing: editing && canWrite, enterPoint: null, setFloatingToolbar }}>
          {renderWidgetBody(item, ctx, canWrite)}
        </WidgetChromeProvider>
      </div>

      {canWrite && (
        <div
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label="Drag to reorder"
          className="absolute left-1.5 top-1.5 z-20 flex h-6 w-6 cursor-grab items-center justify-center rounded-md bg-black/50 text-white/70 opacity-0 backdrop-blur-sm transition-opacity hover:text-white focus-visible:opacity-100 group-hover/tile:opacity-100 active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </div>
      )}

      {editing && floatingToolbar && (
        <div className="absolute inset-x-0 bottom-full z-20 mb-2 flex justify-center">{floatingToolbar}</div>
      )}

      {resizable && (
        <div
          onPointerDown={startResize}
          aria-label="Resize"
          className="absolute bottom-0 right-0 z-20 h-5 w-5 cursor-nwse-resize opacity-0 transition-opacity group-hover/tile:opacity-100"
        >
          <svg viewBox="0 0 20 20" className="h-full w-full text-white/60" aria-hidden>
            <path d="M6 18 18 6M11 18 18 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          </svg>
        </div>
      )}
    </div>
  );
}
