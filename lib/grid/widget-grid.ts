/**
 * The one place that answers "how big is this widget tile, and how far can it
 * grow". Tiles live on a grid of square cells; a widget's size is a whole number
 * of columns and rows, never pixels. Pure data and functions — the grid and the
 * server actions read the same numbers.
 */

export type CellSpan = { colSpan: number; rowSpan: number };

type SpanSpec = {
  /** The size a new widget is created at. */
  default: CellSpan;
  /** A widget that opens as a form and settles into a smaller tile sets this
   *  once when the form completes. */
  settled?: CellSpan;
  min: CellSpan;
  max: CellSpan;
  resizable: boolean;
};

/** Hard bounds whatever the type — also what the server accepts. */
export const MAX_SPAN = 6;

const span = (colSpan: number, rowSpan: number): CellSpan => ({ colSpan, rowSpan });

const FALLBACK_SPEC: SpanSpec = {
  default: span(2, 2),
  min: span(1, 1),
  max: span(4, 4),
  resizable: true,
};

export const WIDGET_SPANS: Record<string, SpanSpec> = {
  // A note is a square preview; it opens large when expanded.
  markdown: { default: span(1, 1), min: span(1, 1), max: span(4, 4), resizable: true },
  media: { default: span(2, 2), min: span(1, 1), max: span(4, 4), resizable: true },
  // The draft form needs room; the saved tile is a compact summary.
  "project-doc": {
    default: span(2, 3),
    settled: span(2, 2),
    min: span(2, 2),
    max: span(4, 4),
    resizable: true,
  },
  bookmark: { default: span(2, 1), min: span(2, 1), max: span(2, 1), resizable: false },
  gallery: { default: span(1, 1), min: span(1, 1), max: span(2, 2), resizable: true },
  code: { default: span(2, 1), min: span(2, 1), max: span(2, 1), resizable: false },
};

function specFor(type: string): SpanSpec {
  return WIDGET_SPANS[type] ?? FALLBACK_SPEC;
}

export function defaultSpan(type: string): CellSpan {
  return { ...specFor(type).default };
}

/** The size a widget settles at when its creation form completes. */
export function settledSpan(type: string): CellSpan {
  return { ...(specFor(type).settled ?? specFor(type).default) };
}

export function isResizable(type: string): boolean {
  return specFor(type).resizable;
}

export function spanLimits(type: string): { min: CellSpan; max: CellSpan } {
  const spec = specFor(type);
  return { min: { ...spec.min }, max: { ...spec.max } };
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Pulls a requested size inside the type's limits. */
export function clampSpan(type: string, requested: CellSpan): CellSpan {
  const { min, max } = spanLimits(type);
  return {
    colSpan: clamp(requested.colSpan, min.colSpan, max.colSpan),
    rowSpan: clamp(requested.rowSpan, min.rowSpan, max.rowSpan),
  };
}

/** A stored row's size, clamped — so a row written under older limits can
 *  never render outside today's. */
export function storedSpan(type: string, colSpan: number, rowSpan: number): CellSpan {
  return clampSpan(type, { colSpan, rowSpan });
}

/** A tile can never be wider than the grid is. */
export function fitToColumns(size: CellSpan, columns: number): CellSpan {
  return { colSpan: Math.min(size.colSpan, Math.max(1, columns)), rowSpan: size.rowSpan };
}

/** How many columns the grid has at a given container width (px). */
export function columnsForWidth(width: number): number {
  if (width < 520) return 2;
  if (width < 900) return 4;
  if (width < 1400) return 6;
  return 8;
}

/** Edge length of one square cell for a container width, columns and gap. */
export function cellSizeFor(width: number, columns: number, gap: number): number {
  if (columns <= 0) return 0;
  return Math.max(0, (width - gap * (columns - 1)) / columns);
}

/** Whole cells covered by a pixel extent, counting the gaps between them —
 *  how a drag distance becomes a new colSpan or rowSpan. */
export function cellsForPixels(pixels: number, cell: number, gap: number): number {
  if (cell <= 0) return 1;
  return Math.max(1, Math.round((pixels + gap) / (cell + gap)));
}

/** A new item goes to the end of the order. */
export function nextPosition(positions: number[]): number {
  return positions.length === 0 ? 0 : Math.max(...positions) + 1;
}

/** Moves one id to the index another id currently has, returning the new order. */
export function reorderIds(ids: string[], activeId: string, overId: string): string[] {
  const from = ids.indexOf(activeId);
  const to = ids.indexOf(overId);
  if (from < 0 || to < 0 || from === to) return ids;
  const next = ids.slice();
  next.splice(from, 1);
  next.splice(to, 0, activeId);
  return next;
}

/** Picks a span for pasted/uploaded media from its aspect ratio. */
export function spanForAspect(width: number, height: number): CellSpan {
  if (!width || !height) return defaultSpan("media");
  const ratio = width / height;
  if (ratio >= 1.6) return span(3, 2);
  if (ratio >= 1.15) return span(2, 2) ;
  if (ratio <= 0.65) return span(2, 3);
  return span(2, 2);
}
