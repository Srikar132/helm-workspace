import * as React from "react";
import { Button, type ButtonProps } from "@/components/ui/button";

interface IconButtonProps extends Omit<ButtonProps, "children" | "aria-label" | "title"> {
  /** Required: an icon-only control with no name is unusable to a screen reader
   *  and a guess to everyone else. Becomes both `aria-label` and the tooltip. */
  label: string;
  /** Shown after the label in the tooltip, e.g. "Ctrl+Z". */
  shortcut?: string;
  icon: React.ReactNode;
}

/** `Button` for icon-only controls. The point of the wrapper is the required
 *  `label`, so a bare `title=` guess can no longer stand in for a name. */
export function IconButton({ label, shortcut, icon, size = "icon-sm", variant = "ghost", ...props }: IconButtonProps) {
  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      aria-label={label}
      title={shortcut ? `${label} (${shortcut})` : label}
      {...props}
    >
      {icon}
    </Button>
  );
}
