"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, Code2, FolderGit2, Images, NotebookPen, Plus } from "lucide-react";

const ADDABLE_WIDGET_TYPES: { type: string; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { type: "markdown", label: "Note", icon: NotebookPen },
  { type: "project-doc", label: "Project Doc", icon: FolderGit2 },
  { type: "bookmark", label: "Bookmark", icon: Bookmark },
  { type: "gallery", label: "Gallery", icon: Images },
  { type: "code", label: "Code", icon: Code2 },
];

/** Bottom-centre "add a widget" control. A stand-in until the dock arrives. */
export function AddWidgetMenu({ onAdd }: { onAdd: (type: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={ref}
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2"
    >
      {open && (
        <div className="flex gap-1 rounded-2xl border border-white/10 bg-zinc-900/95 p-1.5 shadow-2xl backdrop-blur-md">
          {ADDABLE_WIDGET_TYPES.map(({ type, label, icon: Icon }) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                onAdd(type);
                setOpen(false);
              }}
              className="flex w-16 cursor-pointer flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-zinc-900/95 px-4 py-2 text-[13px] font-medium text-zinc-100 shadow-2xl backdrop-blur-md transition-colors hover:bg-zinc-800"
      >
        <Plus className="h-4 w-4" />
        Add widget
      </button>
    </div>
  );
}
