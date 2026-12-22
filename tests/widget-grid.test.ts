import { describe, expect, it } from "vitest";
import {
  WIDGET_SPANS,
  cellSizeFor,
  cellsForPixels,
  clampSpan,
  columnsForWidth,
  defaultSpan,
  fitToColumns,
  isResizable,
  nextPosition,
  reorderIds,
  settledSpan,
  spanForAspect,
  spanLimits,
  storedSpan,
} from "@/lib/grid/widget-grid";
import { KNOWN_WIDGET_TYPES, knownWidgetsOnly } from "@/components/canvas/widget-registry";

describe("span table", () => {
  it("covers every known widget type", () => {
    const missing = [...KNOWN_WIDGET_TYPES].filter((t) => !(t in WIDGET_SPANS));
    expect(missing).toEqual([]);
  });

  it("gives every type a default and a settled size inside its own limits", () => {
    for (const [type, spec] of Object.entries(WIDGET_SPANS)) {
      for (const size of [spec.default, spec.settled ?? spec.default]) {
        expect(size.colSpan, type).toBeGreaterThanOrEqual(spec.min.colSpan);
        expect(size.rowSpan, type).toBeGreaterThanOrEqual(spec.min.rowSpan);
        expect(size.colSpan, type).toBeLessThanOrEqual(spec.max.colSpan);
        expect(size.rowSpan, type).toBeLessThanOrEqual(spec.max.rowSpan);
      }
    }
  });

  it("makes a new note a square", () => {
    expect(defaultSpan("markdown")).toEqual({ colSpan: 1, rowSpan: 1 });
  });

  it("falls back to a sensible size for a type it does not know", () => {
    expect(defaultSpan("mystery")).toEqual({ colSpan: 2, rowSpan: 2 });
    expect(isResizable("mystery")).toBe(true);
  });

  it("lists exactly the tiles that show a resize handle", () => {
    const resizable = Object.keys(WIDGET_SPANS).filter(isResizable).sort();
    expect(resizable).toEqual(["gallery", "markdown", "media", "project-doc"]);
  });

  it("settles a project doc into a smaller tile than its form", () => {
    expect(settledSpan("project-doc").rowSpan).toBeLessThan(defaultSpan("project-doc").rowSpan);
  });
});

describe("clamping", () => {
  it("holds a span inside the type's limits", () => {
    const { min, max } = spanLimits("markdown");
    expect(clampSpan("markdown", { colSpan: 0, rowSpan: 0 })).toEqual(min);
    expect(clampSpan("markdown", { colSpan: 99, rowSpan: 99 })).toEqual(max);
  });

  it("rounds fractions and survives NaN", () => {
    expect(clampSpan("media", { colSpan: 2.4, rowSpan: 2.6 })).toEqual({ colSpan: 2, rowSpan: 3 });
    expect(clampSpan("media", { colSpan: NaN, rowSpan: NaN })).toEqual(spanLimits("media").min);
  });

  it("clamps a stored row written under older limits", () => {
    expect(storedSpan("bookmark", 5, 5)).toEqual({ colSpan: 2, rowSpan: 1 });
  });

  it("never lets a tile be wider than the grid", () => {
    expect(fitToColumns({ colSpan: 4, rowSpan: 2 }, 2)).toEqual({ colSpan: 2, rowSpan: 2 });
    expect(fitToColumns({ colSpan: 1, rowSpan: 1 }, 6)).toEqual({ colSpan: 1, rowSpan: 1 });
  });
});

describe("grid geometry", () => {
  it("picks more columns for wider containers", () => {
    const cols = [400, 700, 1100, 1800].map(columnsForWidth);
    expect(cols).toEqual([2, 4, 6, 8]);
  });

  it("makes cells that exactly fill the width", () => {
    const columns = 6;
    const gap = 16;
    const cell = cellSizeFor(1000, columns, gap);
    expect(cell * columns + gap * (columns - 1)).toBeCloseTo(1000, 5);
  });

  it("turns a dragged pixel extent into whole cells", () => {
    const cell = 150;
    const gap = 16;
    expect(cellsForPixels(150, cell, gap)).toBe(1);
    expect(cellsForPixels(150 + 166, cell, gap)).toBe(2);
    expect(cellsForPixels(10, cell, gap)).toBe(1);
    expect(cellsForPixels(500, 0, gap)).toBe(1);
  });

  it("picks a landscape span for a wide image and a tall one for a portrait", () => {
    expect(spanForAspect(1920, 1080).colSpan).toBeGreaterThan(spanForAspect(1080, 1920).colSpan);
    expect(spanForAspect(1080, 1920).rowSpan).toBeGreaterThan(spanForAspect(1920, 1080).rowSpan);
    expect(spanForAspect(0, 0)).toEqual(defaultSpan("media"));
  });
});

describe("ordering", () => {
  it("puts a new widget after everything else", () => {
    expect(nextPosition([])).toBe(0);
    expect(nextPosition([0, 1, 5])).toBe(6);
  });

  it("moves an item to where another was", () => {
    expect(reorderIds(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"]);
    expect(reorderIds(["a", "b", "c", "d"], "d", "b")).toEqual(["a", "d", "b", "c"]);
  });

  it("returns the same order for a no-op or an unknown id", () => {
    const ids = ["a", "b", "c"];
    expect(reorderIds(ids, "b", "b")).toBe(ids);
    expect(reorderIds(ids, "x", "b")).toBe(ids);
  });
});

describe("registry", () => {
  it("drops widgets whose type no longer exists", () => {
    const base = { position: 0, colSpan: 1, rowSpan: 1, hidden: false };
    const kept = knownWidgetsOnly([
      { id: "a", type: "markdown", ...base },
      { id: "b", type: "board", ...base },
      { id: "c", type: "landmark", ...base },
    ]);
    expect(kept.map((i) => i.id)).toEqual(["a"]);
  });
});
