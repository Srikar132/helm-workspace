"use client";

import { createContext, useContext } from "react";
import type { CellSpan } from "@/lib/grid/widget-grid";

export type GridWidgetSummary = {
  id: string;
  type: string;
  data?: Record<string, unknown>;
};

type WidgetActions = {
  widgets: GridWidgetSummary[];
  addWidget: (type: string, initialData?: Record<string, unknown>) => string;
  updateWidgetData: (id: string, data: Record<string, unknown>) => void;
  deleteWidget: (id: string) => void;
  getPendingFile: (id: string) => File | undefined;
  clearPendingFile: (id: string) => void;
  /** Sets a widget's size in whole grid cells (clamped to its type's limits). */
  resizeWidget: (id: string, span: CellSpan) => void;
};

const WidgetActionsContext = createContext<WidgetActions | null>(null);

export const CanvasActionsProvider = WidgetActionsContext.Provider;

export function useCanvasActions(): WidgetActions {
  const ctx = useContext(WidgetActionsContext);
  if (!ctx) {
    throw new Error("useCanvasActions must be used within the widget grid.");
  }
  return ctx;
}
