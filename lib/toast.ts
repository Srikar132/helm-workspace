import { Toast } from "@base-ui/react/toast";

const createToastManager = Toast.createToastManager;

/** One global manager, importable from anywhere (mutation callbacks, plain
 *  event handlers) — not tied to a component tree, unlike useToastManager().
 *  <Toaster /> (components/ui/toast.tsx) renders whatever's added here. */
export const toastManager = createToastManager();

/** Tell the user a write failed. `err` is whatever a `useMutation` `onError`
 *  receives; `unwrapAction` turns a server action's `{ error }` into the
 *  message shown here, so no stack or server detail reaches the UI. */
export function notifyError(err: unknown, fallback = "Something went wrong. Please try again.") {
  const message = err instanceof Error && err.message ? err.message : fallback;
  toastManager.add({ type: "error", title: message });
}

export function notifySuccess(title: string) {
  toastManager.add({ type: "success", title });
}
