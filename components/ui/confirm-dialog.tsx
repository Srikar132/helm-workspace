"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive. Default true: nearly every
   *  caller is a delete. */
  destructive?: boolean;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = React.createContext<ConfirmFn | null>(null);

interface Pending {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

/** One dialog for the whole app. `useConfirm()` returns a function that opens
 *  it and resolves true/false, so a call site swaps `window.confirm(...)` for
 *  `await confirm({...})` without owning any open-state itself. */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = React.useState<Pending | null>(null);

  const confirm = React.useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      // A second request while one is open settles the first as "no".
      setPending((prev) => {
        prev?.resolve(false);
        return { options, resolve };
      });
    });
  }, []);

  function settle(value: boolean) {
    pending?.resolve(value);
    setPending(null);
  }

  const options = pending?.options;
  const destructive = options?.destructive ?? true;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog open={pending !== null} onOpenChange={(open) => !open && settle(false)}>
        <DialogContent showCloseButton={false}>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              settle(true);
            }}
          >
            <div className="grid gap-1.5">
              <DialogTitle>{options?.title}</DialogTitle>
              {options?.description && <DialogDescription>{options.description}</DialogDescription>}
            </div>
            <div className="flex justify-end gap-2">
              {/* px-3: Button's default padding is asymmetric (it leaves room for a badge icon). */}
              <Button type="button" variant="ghost" size="sm" className="px-3" onClick={() => settle(false)}>
                {options?.cancelLabel ?? "Cancel"}
              </Button>
              <Button type="submit" size="sm" className="px-3" variant={destructive ? "destructive" : "default"} autoFocus>
                {options?.confirmLabel ?? (destructive ? "Delete" : "Confirm")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const confirm = React.useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return confirm;
}
