"use client";

import dynamic from "next/dynamic";
import { CanvasChrome } from "@/components/canvas/canvas-chrome";
import type { WidgetLayoutItem } from "@/lib/db";
import type { DocProjectSummary } from "@/lib/actions/docs";
import type { GalleryPreview } from "@/lib/actions/galleries";
// dnd-kit + every widget component (Tiptap included, via widget-tile.tsx's
// imports) hang off this one import — code-splitting it keeps that whole bundle
// out of the initial route JS. No SSR: the grid sizes itself from the measured
// container width, so a server-rendered pass buys nothing here.
const WidgetGrid = dynamic(() => import("@/components/grid/widget-grid").then((m) => m.WidgetGrid), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#1e1f20]" />,
});

interface WorkspaceDashboardProps {
  slug: string;
  canWrite: boolean;
  initialLayout: WidgetLayoutItem[];
  initialProjectSummaries: Record<string, DocProjectSummary>;
  initialGalleryPreviews: Record<string, GalleryPreview>;
}

// The QueryClient itself lives at the root layout (app/providers.tsx) —
// scoped here, it got torn down and rebuilt on every client-side nav away
// from and back to the workspace, wiping the whole cache each time. Query keys
// (["docProject", id], ["galleryPreview", id], ...) are already unique by
// UUID, so sharing one client across workspace switches doesn't risk any
// cross-workspace bleed.
export function WorkspaceDashboard({
  slug,
  canWrite,
  initialLayout,
  initialProjectSummaries,
  initialGalleryPreviews,
}: WorkspaceDashboardProps) {
  return (
    <div className="relative h-dvh w-dvw overflow-hidden bg-[#1e1f20] text-[#e8eaed] font-sans">
      <WidgetGrid
        initialLayout={initialLayout}
        ctx={{ canWrite, slug, initialProjectSummaries, initialGalleryPreviews }}
      />
      <CanvasChrome />
    </div>
  );
}
