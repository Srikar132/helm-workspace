"use client";

import dynamic from "next/dynamic";
import { CanvasChrome } from "@/components/canvas/canvas-chrome";
import type { WidgetLayoutItem } from "@/lib/db";
import type { DocProjectSummary } from "@/lib/actions/docs";
import type { GalleryPreview } from "@/lib/actions/galleries";
import { Landmark } from "@/lib/actions/landmarks";
import type { CanvasCommentsConfig } from "@/components/canvas/comments/canvas-comments-context";
// react-flow + dnd-kit + every widget component (Tiptap included, via
// widget-node.tsx's static imports) all hang off this one import — code-
// splitting it keeps that whole bundle out of the initial route JS. No SSR:
// react-flow measures the DOM on mount, so a server-rendered pass buys
// nothing here anyway.
const CanvasShell = dynamic(() => import("@/components/canvas/canvas-shell").then((m) => m.CanvasShell), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#1e1f20]" />,
});

interface WorkspaceDashboardProps {
  slug: string;
  canWrite: boolean;
  initialLayout: WidgetLayoutItem[];
  initialProjectSummaries: Record<string, DocProjectSummary>;
  initialGalleryPreviews: Record<string, GalleryPreview>;
  initialLandmarks: Record<string, Landmark>;
  /** The workspace's HOME landmark — the canvas opens centered on it. */
  initialDefaultLandmark?: Landmark | null;
  comments: CanvasCommentsConfig;
}

// The QueryClient itself lives at the root layout (app/providers.tsx) —
// scoped here, it got torn down and rebuilt on every client-side nav away
// from and back to the canvas, wiping the whole cache each time. Query keys
// (["docProject", id], ["galleryPreview", id], ...) are already unique by
// UUID, so sharing one client across workspace switches doesn't risk any
// cross-workspace bleed.
export function WorkspaceDashboard({
  slug,
  canWrite,
  initialLayout,
  initialProjectSummaries,
  initialGalleryPreviews,
  initialLandmarks,
  initialDefaultLandmark,
  comments,
}: WorkspaceDashboardProps) {
  return (
    <div className="relative h-dvh w-dvw overflow-hidden bg-[#1e1f20] text-[#e8eaed] font-sans">
      <CanvasShell
        slug={slug}
        initialLayout={initialLayout}
        canWrite={canWrite}
        initialProjectSummaries={initialProjectSummaries}
        initialGalleryPreviews={initialGalleryPreviews}
        initialLandmarks={initialLandmarks}
        initialDefaultLandmark={initialDefaultLandmark}
        comments={comments}
      />
      <CanvasChrome />
    </div>
  );
}
