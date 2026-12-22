import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  hint?: string;
  /** A button or link: the one thing the user can do next. */
  action?: React.ReactNode;
  className?: string;
}

/** What a list, grid or card shows when there is nothing in it yet. One shape
 *  so every empty surface says what it is and what to do, instead of a blank
 *  rectangle. */
export function EmptyState({ icon: Icon, title, hint, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 p-6 text-center", className)}>
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/40 text-ink-muted">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="text-ui font-medium text-ink">{title}</p>
      {hint && <p className="max-w-[28ch] text-xs text-ink-muted">{hint}</p>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
