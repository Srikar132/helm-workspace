// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, createElement, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ConfirmProvider, useConfirm, type ConfirmOptions } from "@/components/ui/confirm-dialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Ask = (options: ConfirmOptions) => Promise<boolean>;
const handle: { ask: Ask | null } = { ask: null };
const ask: Ask = (options) => {
  if (!handle.ask) throw new Error("Probe has not mounted");
  return handle.ask(options);
};

function Probe() {
  const confirm = useConfirm();
  useEffect(() => {
    handle.ask = confirm;
  }, [confirm]);
  return null;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(createElement(ConfirmProvider, null, createElement(Probe))));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.replaceChildren();
  handle.ask = null;
});

function buttonByText(text: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
  if (!found) throw new Error(`no button "${text}"`);
  return found as HTMLButtonElement;
}

describe("useConfirm", () => {
  it("shows the title and resolves true on confirm", async () => {
    let result: Promise<boolean> | undefined;
    act(() => {
      result = ask({ title: "Delete this file?", description: "Gone for good." });
    });
    expect(document.body.textContent).toContain("Delete this file?");
    expect(document.body.textContent).toContain("Gone for good.");
    act(() => buttonByText("Delete").click());
    await expect(result).resolves.toBe(true);
  });

  it("resolves false on cancel", async () => {
    let result: Promise<boolean> | undefined;
    act(() => {
      result = ask({ title: "Remove member?" });
    });
    act(() => buttonByText("Cancel").click());
    await expect(result).resolves.toBe(false);
  });

  it("a second request settles the first as false", async () => {
    let first: Promise<boolean> | undefined;
    act(() => {
      first = ask({ title: "One" });
    });
    act(() => {
      void ask({ title: "Two" });
    });
    await expect(first).resolves.toBe(false);
  });

  it("non-destructive requests use the Confirm label by default", () => {
    act(() => {
      void ask({ title: "Proceed?", destructive: false });
    });
    expect(() => buttonByText("Confirm")).not.toThrow();
  });
});
