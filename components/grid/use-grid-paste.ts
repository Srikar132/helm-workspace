import { useEffect } from "react";

const MEDIA_MIME_PATTERN = /^(image|video)\//;
// A pasted string becomes a bookmark only if it's *just* a URL — no other
// text, no whitespace/newlines. Anything else becomes a note instead.
const URL_PASTE_PATTERN = /^https?:\/\/\S+$/i;

// A paste that lands in a text field or a rich-text editor belongs to that
// field, not the grid. This listener is on `document`, so without this check
// every paste inside a widget's own input/editor ALSO spawned a stray tile.
function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("input, textarea, select, [contenteditable='true'], .ProseMirror"));
}

interface UseGridPasteArgs {
  canWrite: boolean;
  addWidget: (type: string, initialData?: Record<string, unknown>) => string;
  addMediaFiles: (files: File[]) => void;
}

/**
 * "External content enters the grid" — pasted files become media widgets, a
 * pasted bare URL becomes a bookmark (fetching its own preview), any other
 * pasted text becomes a note; dropped files behave the same way.
 */
export function useGridPaste({ canWrite, addWidget, addMediaFiles }: UseGridPasteArgs) {
  useEffect(() => {
    function handlePaste(e: ClipboardEvent) {
      if (!canWrite) return;
      if (e.defaultPrevented || isEditableTarget(e.target)) return;
      const items = e.clipboardData?.items;
      if (!items) return;

      const files: File[] = [];
      for (const item of items) {
        if (item.kind === "file" && MEDIA_MIME_PATTERN.test(item.type)) {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
      if (files.length) {
        e.preventDefault();
        addMediaFiles(files);
        return;
      }

      const text = e.clipboardData?.getData("text/plain")?.trim();
      if (!text) return;

      e.preventDefault();
      if (URL_PASTE_PATTERN.test(text)) {
        addWidget("bookmark", { pendingUrl: text });
      } else {
        // Handed over as raw markdown source, not a pre-built doc: parsing it
        // needs the note's own editor, so MarkdownWidget consumes this on mount.
        addWidget("markdown", { pendingMarkdown: text });
      }
    }

    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [canWrite, addMediaFiles, addWidget]);

  function handleDragOver(event: React.DragEvent) {
    if (canWrite) event.preventDefault();
  }

  function handleDrop(event: React.DragEvent) {
    if (!canWrite) return;
    const files = Array.from(event.dataTransfer.files).filter((f) => MEDIA_MIME_PATTERN.test(f.type));
    if (!files.length) return;
    event.preventDefault();
    addMediaFiles(files);
  }

  return { handleDragOver, handleDrop };
}
