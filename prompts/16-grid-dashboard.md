# Replace the canvas with a bento grid of widgets and a dock

**Date:** 2026-12-22
**Branch:** one branch per step, each PR'd into `feature/ui-foundation` (see "Delivery")
**Status:** draft — not approved. Nothing is built.

## Goal

The workspace stops being an infinite pan/zoom canvas. It becomes a **grid of widget tiles** that arrange themselves (bento layout, reference image 1: tiles of different sizes snapped to one grid). Tiles reorder by drag. Dragging a tile to the **bottom dock** hides it; the dock (reference image 2, macOS-style magnify) lists hidden widgets and is where widgets are added and restored. The right-hand widget selection goes away. Notes and galleries show a compact tile with an expand button that opens a large dialog or a full page.

Done means: opening a workspace shows the grid; tiles can be reordered, resized in whole cells, hidden to the dock and restored; notes/gallery/draw/docs expand; links live in one Links widget.

## What I read

- `AGENTS.md`, `CLAUDE.md`, tracker.
- `lib/db.ts` — `widgets` row has `x, y, width, height, data`; one row per widget; unique `(id, organizationId)`.
- `lib/actions/widgets.ts` — actions: `getMyWidgetLayout`, `createWidgetAction`, `updateWidgetPositionAction`, `updateWidgetSizeAction`, `updateWidgetDataAction`, `deleteWidgetAction`.
- `components/canvas/*` — `canvas-shell` (xyflow), `widget-registry`, `widget-node`, `widget-toolbar` (right-side dnd-kit palette), `canvas-mode-toolbar`, `draw-canvas-overlay`, `comments/*`, `landmark-widget`.
- `lib/canvas/widget-sizing.ts`, `widget-interaction.ts` — free pixel sizes; mode × phase table.
- `@dnd-kit` is already a dependency.

## Decisions (from the user)

- **Bento grid**, not canvas. Tiles snap to cells; layout packs itself.
- **Tile size = whole cells**, user drag-resizes and it snaps to the grid.
- **Notes**: square (1×1 default) preview tile, expand button top-right → large Notion-style dialog, with "open as page" option.
- **Gallery**: tile with cover, expand button → existing gallery page.
- **Draw**: kept as ONE tile. Expand opens a large dialog with a silver-grey background, drawing tools along the bottom, full-screen toggle and close at the top.
- **Landmarks and comment pins: dropped** (they are anchored to canvas coordinates).
- **Dock**: drag a tile to the bottom to hide it; dock icons magnify near the cursor; click restores; "+" adds new widgets. Hide is not delete — delete is a separate action.
- **Links**: ONE Links widget holding many links (not one tile per link).
- **Delivery in steps**, each reviewable.

## Assumptions (correct me)

- A. Layout is per workspace-and-user as today (the widget row already carries `userId`; keep that behaviour).
- B. Grid is 12 columns on desktop, fewer on narrow screens; the page scrolls vertically.
- C. Existing canvas widgets are converted once: ordered by `y` then `x`, sizes rounded to the nearest cell span. Exact positions are lost by design.
- D. Hidden state is a column on the widget row, not a separate table.
- E. Retired data (landmark rows, comment threads, `x`/`y`) is left in the database untouched; code stops reading it.

## Rejected

- Free pixel resize on a grid: breaks the tidy packing.
- One bookmark tile per link: wastes grid cells.
- Keeping xyflow "just for the grid": it is a node-graph library; sortable grid is simpler with dnd-kit + CSS grid.

## Steps

### Step 1 — Grid, reorder, resize (this is the foundation; ship first)

- CSS grid layout component; tiles rendered from the existing registry; order by a new `position` column; size in `colSpan` × `rowSpan`.
- dnd-kit sortable reordering, persisted per widget (debounced as today).
- Corner resize that snaps to cells, clamped by a new cell-based table replacing `lib/canvas/widget-sizing.ts`.
- Remove xyflow canvas, pan/zoom, mode toolbar, marquee, laser; remove the right-hand toolbar (add flow temporarily via a simple "Add widget" button until step 3).
- Migration: add `position`, `col_span`, `row_span`, `hidden` (default false); backfill from x/y; stop writing x/y. Keep old columns.

### Step 2 — Expand dialogs

- Notes: square tile preview + expand → large dialog / page. Gallery: expand → page. Project docs: expand → docs page. Draw: tile + large dialog with bottom tools, fullscreen, close.
- Drops `TEXT_EDITING_WIDGET_TYPES` and the `editing` phase.

### Step 3 — Dock

- Bottom dock with magnify effect, drag-to-hide, click-to-restore, "+" to add, delete action.

### Step 4 — Links widget

- Single widget with a list of links, favicons via existing bookmark metadata code; paste URL adds to it; migrate existing bookmark widgets into it (or leave them hidden).

Each step: own branch, own PR into `feature/ui-foundation`, own detailed prompt addendum for approval before coding.

## Files I expect to touch (step 1)

| File | Change |
| ---- | ------ |
| `lib/db.ts` + new migration | add `position`, `col_span`, `row_span`, `hidden` |
| `lib/actions/widgets.ts` | order/resize/hide actions replace position/size actions; role check `canWriteWidgets`, org-scoped |
| `lib/canvas/widget-sizing.ts` | replace with cell-based size table |
| `components/canvas/widget-registry.ts` | drop canvas-only types and fields |
| new `components/grid/*` | grid, tile chrome, sortable + resize handle |
| `components/workspace-dashboard.tsx`, `app/workspace/[slug]/page.tsx` | render grid instead of canvas |
| delete | `canvas-shell`, `canvas-mode-toolbar`, `draw-canvas-overlay`, `comments/*`, `landmark-widget`, `use-canvas-paste`(re-add in step 4), xyflow dependency |
| tests | sizing/ordering logic tests |

## Security

- Every action keeps `requireViewerContext()`, `organizationId` scoping, `canWriteWidgets`, and the existing rate limiters (`checkDragRateLimit` for reorder/resize). Sizes and positions clamped server-side. No new secrets.

## Client data flow

- Same TanStack Query path; workspace-scoped layout key; one `QueryClient`. Reorder is optimistic with one retry and the shared save-failure signal.

## Acceptance criteria (step 1)

- [ ] Workspace opens on a grid, not a canvas; no pan/zoom.
- [ ] Tiles reorder by drag and stay in order after reload.
- [ ] Tiles resize in whole cells within limits and persist.
- [ ] Existing widgets appear, ordered top-to-bottom, left-to-right as before.
- [ ] A view-only member sees the grid and cannot reorder or resize.
- [ ] No xyflow import remains.

## Checks

The four from `AGENTS.md` section 12, run from `E:\` (uppercase), plus `npx drizzle-kit generate` then `npm run db:migrate` **after** confirming the target database, and a manual pass on port 3001.

## Manual test (step 1)

1. `npm run dev`, open a workspace: grid shown.
2. Drag a tile to a new spot, reload: order kept.
3. Drag a tile corner: it snaps to cells, reload: size kept.
4. Sign in as a view-only member: no drag or resize handles.

## Open questions

- Visual details (spacing, tile radius, colours, dock look) wait for the user's reference images; step 1 uses the existing theme tokens.
- Mobile: grid collapses to one or two columns; no separate design.
