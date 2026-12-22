import { useMutation } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { WIDGET_SAVE_RETRY, type SaveStatus } from "@/components/canvas/hooks/use-save-status";
import {
  createWidgetAction,
  deleteWidgetAction,
  reorderWidgetsAction,
  updateWidgetDataAction,
  updateWidgetSpanAction,
} from "@/lib/actions/widgets";
import { unwrapAction } from "@/lib/query-utils";
import { toPlainJson } from "@/lib/utils";
import { notifyError } from "@/lib/toast";
import type { WidgetLayoutItem } from "@/lib/db";
import { clampSpan, defaultSpan, nextPosition, type CellSpan } from "@/lib/grid/widget-grid";

const REORDER_DEBOUNCE_MS = 400;
const DATA_DEBOUNCE_MS = 1200;

/**
 * The grid's widget list and every write that changes it. Each call writes
 * exactly the row(s) it touches — reorder is one statement for the whole
 * order, everything else is one row.
 */
export function useGridWidgets(initialLayout: WidgetLayoutItem[], saveStatus: SaveStatus) {
  const { reportSaveFailed, reportSaveSucceeded } = saveStatus;
  const [items, setItems] = useState<WidgetLayoutItem[]>(initialLayout);

  // Only `mutate` is destructured, deliberately: useMutation returns a NEW
  // result object on every render, so listing the whole mutation in a callback's
  // deps makes the callback change identity every render and can loop an effect.
  // `mutate` is referentially stable.
  const { mutate: saveWidgetData } = useMutation({
    ...WIDGET_SAVE_RETRY,
    mutationFn: (input: { id: string; widgetData: Record<string, unknown> }) =>
      unwrapAction(updateWidgetDataAction(input.id, input.widgetData)),
    onError: (err) => {
      console.error("Failed to save widget data:", err);
      reportSaveFailed();
    },
    onSuccess: reportSaveSucceeded,
  });

  const updateSaveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const latestWidgetData = useRef<Map<string, Record<string, unknown>>>(new Map());

  // Flush pending debounced saves before the tab closes or the grid unmounts.
  useEffect(() => {
    const timers = updateSaveTimers.current;
    const latest = latestWidgetData.current;

    function flushPendingSaves() {
      timers.forEach((timer, id) => {
        clearTimeout(timer);
        const data = latest.get(id);
        if (data) saveWidgetData({ id, widgetData: data });
      });
      timers.clear();
    }

    window.addEventListener("beforeunload", flushPendingSaves);
    return () => {
      window.removeEventListener("beforeunload", flushPendingSaves);
      flushPendingSaves();
    };
  }, [saveWidgetData]);

  const updateWidgetData = useCallback(
    (id: string, widgetData: Record<string, unknown>) => {
      // Rebuilt as plain JSON before it crosses the server-action boundary:
      // ProseMirror's mark `attrs` are null-prototype objects, which React Flight
      // cannot serialize (see lib/plain-json.ts).
      const plain = toPlainJson(widgetData);
      latestWidgetData.current.set(id, plain);
      setItems((current) => current.map((item) => (item.id === id ? { ...item, data: plain } : item)));

      const existing = updateSaveTimers.current.get(id);
      if (existing) clearTimeout(existing);
      updateSaveTimers.current.set(
        id,
        setTimeout(() => {
          updateSaveTimers.current.delete(id);
          saveWidgetData({ id, widgetData: plain });
        }, DATA_DEBOUNCE_MS),
      );
    },
    [saveWidgetData],
  );

  const { mutate: saveSpan } = useMutation({
    ...WIDGET_SAVE_RETRY,
    mutationFn: (input: { id: string } & CellSpan) => unwrapAction(updateWidgetSpanAction(input)),
    onError: (err) => {
      console.error("Failed to save widget size:", err);
      reportSaveFailed();
    },
    onSuccess: reportSaveSucceeded,
  });

  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const resizeWidget = useCallback(
    (id: string, span: CellSpan) => {
      const target = itemsRef.current.find((item) => item.id === id);
      if (!target) return;
      const applied = clampSpan(target.type, span);
      setItems((current) => current.map((item) => (item.id === id ? { ...item, ...applied } : item)));
      saveSpan({ id, colSpan: applied.colSpan, rowSpan: applied.rowSpan });
    },
    [saveSpan],
  );

  const { mutate: saveOrder } = useMutation({
    ...WIDGET_SAVE_RETRY,
    mutationFn: (ids: string[]) => unwrapAction(reorderWidgetsAction({ ids })),
    onError: (err) => {
      console.error("Failed to save widget order:", err);
      reportSaveFailed();
    },
    onSuccess: reportSaveSucceeded,
  });

  const orderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reorderWidgets = useCallback(
    (ids: string[]) => {
      setItems((current) => {
        const byId = new Map(current.map((item) => [item.id, item]));
        const ordered = ids.flatMap((id, index) => {
          const item = byId.get(id);
          return item ? [{ ...item, position: index }] : [];
        });
        const rest = current.filter((item) => !ids.includes(item.id));
        return [...ordered, ...rest];
      });
      if (orderTimer.current) clearTimeout(orderTimer.current);
      orderTimer.current = setTimeout(() => {
        orderTimer.current = null;
        saveOrder(ids);
      }, REORDER_DEBOUNCE_MS);
    },
    [saveOrder],
  );

  // Pending uploads live only in memory — a raw File can't be persisted.
  const pendingFiles = useRef<Map<string, File>>(new Map());
  const getPendingFile = useCallback((id: string) => pendingFiles.current.get(id), []);
  const clearPendingFile = useCallback((id: string) => {
    pendingFiles.current.delete(id);
  }, []);

  const { mutate: deleteWidgetRow } = useMutation({
    mutationFn: (id: string) => unwrapAction(deleteWidgetAction(id)),
    onError: (err) => {
      console.error("Failed to delete widget:", err);
      notifyError(err, "Couldn't delete the widget.");
    },
  });

  const deleteWidget = useCallback(
    (id: string) => {
      pendingFiles.current.delete(id);
      setItems((current) => current.filter((item) => item.id !== id));
      deleteWidgetRow(id);
    },
    [deleteWidgetRow],
  );

  const { mutate: createWidgetRow } = useMutation({
    ...WIDGET_SAVE_RETRY,
    mutationFn: (input: { id: string; type: string; data?: Record<string, unknown> }) =>
      unwrapAction(createWidgetAction(input)),
    onSuccess: reportSaveSucceeded,
    onError: (err, input) => {
      console.error("Failed to create widget:", err);
      reportSaveFailed();
      // The optimistic tile never made it to the server — pull it back out
      // rather than leaving a widget that will vanish on reload unexplained.
      setItems((current) => current.filter((item) => item.id !== input.id));
    },
  });

  const addWidget = useCallback(
    (type: string, initialData?: Record<string, unknown>) => {
      const id = `${type}-${crypto.randomUUID()}`;
      const data = initialData ? toPlainJson(initialData) : undefined;
      setItems((current) => [
        ...current,
        {
          id,
          type,
          position: nextPosition(current.map((item) => item.position)),
          ...defaultSpan(type),
          hidden: false,
          data,
        },
      ]);
      createWidgetRow({ id, type, data });
      return id;
    },
    [createWidgetRow],
  );

  // A pasted/dropped file becomes its own widget immediately (status:
  // "uploading"), with the File registered under that id so MediaWidget can
  // pick it up and start the real upload itself.
  const addMediaFiles = useCallback(
    (files: File[]) => {
      for (const file of files) {
        const id = addWidget("media");
        pendingFiles.current.set(id, file);
      }
    },
    [addWidget],
  );

  return {
    items,
    updateWidgetData,
    deleteWidget,
    resizeWidget,
    reorderWidgets,
    addWidget,
    addMediaFiles,
    getPendingFile,
    clearPendingFile,
  };
}
