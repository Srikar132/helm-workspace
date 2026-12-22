/**
 * Single source of truth for "what widget types exist and how they behave."
 * Adding a new widget type means touching this file (and the size table in
 * lib/grid/widget-grid.ts), not hunting through the grid component.
 *
 * Dropping a type from KNOWN_WIDGET_TYPES retires its existing rows without a
 * data migration: `knownWidgetsOnly` filters out anything this no longer
 * recognises, so saved copies simply stop appearing. That is how the board,
 * mail summary, landmark and (for now) draw widgets were retired.
 */

import type { WidgetLayoutItem } from "@/lib/db";
import type { DocProjectSummary } from "@/lib/actions/docs";
import type { GalleryPreview } from "@/lib/actions/galleries";

export const KNOWN_WIDGET_TYPES = new Set([
  "bookmark",
  "code",
  "gallery",
  "markdown",
  "media",
  "project-doc",
]);

export function widgetTitle(type: string): string {
  switch (type) {
    case "bookmark":
      return "Bookmark";
    case "code":
      return "Code";
    case "gallery":
      return "Gallery";
    case "markdown":
      return "Note";
    case "media":
      return "Media";
    case "project-doc":
      return "Project";
    default:
      return type;
  }
}

/** Server-prefetched data a tile may need, passed down once from the page. */
export type WidgetContext = {
  canWrite: boolean;
  slug: string;
  initialProjectSummaries: Record<string, DocProjectSummary>;
  initialGalleryPreviews: Record<string, GalleryPreview>;
};

/** Anything saved whose type is no longer known is dropped. */
export function knownWidgetsOnly(items: WidgetLayoutItem[]): WidgetLayoutItem[] {
  return items.filter((item) => KNOWN_WIDGET_TYPES.has(item.type));
}
