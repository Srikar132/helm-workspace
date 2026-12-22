"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy } from "@dnd-kit/sortable";
import { CanvasActionsProvider } from "@/components/canvas/canvas-actions-context";
import { useSaveStatus } from "@/components/canvas/hooks/use-save-status";
import { AddWidgetMenu } from "@/components/grid/add-widget-menu";
import { useGridPaste } from "@/components/grid/use-grid-paste";
import { useGridWidgets } from "@/components/grid/use-grid-widgets";
import { WidgetTile } from "@/components/grid/widget-tile";
import type { WidgetContext } from "@/components/canvas/widget-registry";
import type { WidgetLayoutItem } from "@/lib/db";
import { cellSizeFor, columnsForWidth, reorderIds } from "@/lib/grid/widget-grid";

const GAP = 16;
const SIDE_PADDING = 24;

interface WidgetGridProps {
  initialLayout: WidgetLayoutItem[];
  ctx: WidgetContext;
}

/** The workspace: a bento grid of square cells. Tiles span whole cells, pack
 *  themselves (`dense`), reorder by drag and resize by dragging a corner. */
export function WidgetGrid({ initialLayout, ctx }: WidgetGridProps) {
  const { canWrite } = ctx;
  const saveStatus = useSaveStatus();
  const {
    items,
    updateWidgetData,
    deleteWidget,
    resizeWidget,
    reorderWidgets,
    addWidget,
    addMediaFiles,
    getPendingFile,
    clearPendingFile,
  } = useGridWidgets(initialLayout, saveStatus);

  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const inner = Math.max(0, width - SIDE_PADDING * 2);
  const columns = columnsForWidth(inner);
  const cell = cellSizeFor(inner, columns, GAP);

  const visible = useMemo(
    () => items.filter((item) => !item.hidden).sort((a, b) => a.position - b.position),
    [items],
  );
  const visibleIds = useMemo(() => visible.map((item) => item.id), [visible]);

  // A small distance before a drag starts keeps a click on the grip a click.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const next = reorderIds(visibleIds, String(active.id), String(over.id));
    if (next !== visibleIds) reorderWidgets(next);
  }

  const { handleDragOver, handleDrop } = useGridPaste({ canWrite, addWidget, addMediaFiles });

  // `?focus=<widgetId>` — where a notification link lands: scroll to the tile.
  const searchParams = useSearchParams();
  const focusId = searchParams.get("focus");
  useEffect(() => {
    if (!focusId) return;
    document.getElementById(`widget-${focusId}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    window.history.replaceState(null, "", window.location.pathname);
  }, [focusId]);

  const summaries = useMemo(
    () => items.map((item) => ({ id: item.id, type: item.type, data: item.data })),
    [items],
  );
  const handleAdd = useCallback((type: string) => void addWidget(type), [addWidget]);

  const ready = width > 0;

  return (
    <CanvasActionsProvider
      value={{
        widgets: summaries,
        addWidget,
        updateWidgetData,
        deleteWidget,
        getPendingFile,
        clearPendingFile,
        resizeWidget,
      }}
    >
      <div
        ref={containerRef}
        className="relative h-full w-full overflow-y-auto overflow-x-hidden"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {ready && (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={visibleIds} strategy={rectSortingStrategy}>
              <div
                className="mx-auto pb-28 pt-20"
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${columns}, ${cell}px)`,
                  gridAutoRows: `${cell}px`,
                  gridAutoFlow: "dense",
                  gap: GAP,
                  width: columns * cell + (columns - 1) * GAP,
                }}
              >
                {visible.map((item) => (
                  <WidgetTile
                    key={item.id}
                    item={item}
                    ctx={ctx}
                    cell={cell}
                    gap={GAP}
                    columns={columns}
                    onResize={resizeWidget}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

        {ready && visible.length === 0 && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-zinc-500">
            {canWrite ? "Nothing here yet — add a widget below." : "Nothing here yet."}
          </p>
        )}
      </div>

      {canWrite && <AddWidgetMenu onAdd={handleAdd} />}

      {saveStatus.saveFailed && (
        <div className="pointer-events-none fixed bottom-[max(4.5rem,env(safe-area-inset-bottom))] left-1/2 z-20 -translate-x-1/2 rounded-full border border-destructive/30 bg-popover/95 px-4 py-2 text-[12.5px] text-destructive shadow-2xl backdrop-blur-md">
          Couldn&apos;t save your changes — check your connection.
        </div>
      )}
    </CanvasActionsProvider>
  );
}
