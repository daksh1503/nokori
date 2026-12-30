import * as Dialog from "@radix-ui/react-dialog";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastOutlet, ToastProvider, useMessageWait, useToast } from "@/components/ui/toast";
import messages from "@/messages/en.json";

const undo = vi.fn();

/** A screen with a message to show, and two sheets that may lie over it. */
function Screen({ wait }: { wait?: () => Promise<unknown> | null }) {
  const toast = useToast();
  const [open, setOpen] = useState<string[]>([]);
  useMessageWait(wait ?? (() => null));
  const toggle = (name: string) =>
    setOpen((all) => (all.includes(name) ? all.filter((x) => x !== name) : [...all, name]));
  return (
    <>
      <button
        type="button"
        onClick={() =>
          toast({ kind: "success", message: "Removed", action: { label: "Undo", run: undo } })
        }
      >
        Say it
      </button>
      <button type="button" onClick={() => toast({ kind: "error", message: "It failed" })}>
        Say the error
      </button>
      {["board", "form"].map((name) => (
        <div key={name}>
          <button type="button" onClick={() => toggle(name)}>
            Toggle {name}
          </button>
          <Dialog.Root open={open.includes(name)} modal={false}>
            <Dialog.Portal>
              <Dialog.Content aria-describedby={undefined}>
                <Dialog.Title>{name}</Dialog.Title>
                <button type="button">Something in {name}</button>
                <ToastOutlet />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      ))}
    </>
  );
}

const show = (wait?: () => Promise<unknown> | null) =>
  render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ToastProvider>
        <Screen wait={wait} />
      </ToastProvider>
    </NextIntlClientProvider>,
  );
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const message = () => screen.getByText("Removed");
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  undo.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("a message while a sheet is open", () => {
  it("stands inside the sheet on top, and goes back when it closes", () => {
    show();
    press("Say it");
    const box = message();
    press("Toggle board");
    expect(screen.getByRole("dialog", { name: "board" })).toContainElement(box);
    press("Toggle form");
    expect(screen.getByRole("dialog", { name: "form" })).toContainElement(box);
    press("Toggle form");
    expect(screen.getByRole("dialog", { name: "board" })).toContainElement(box);
    press("Toggle board");
    // the very same element: nothing was made anew, so nothing is said again
    expect(message()).toBe(box);
    expect(box).toBeInTheDocument();
  });

  it("offers its key there", () => {
    show();
    press("Toggle board");
    press("Say it");
    const board = screen.getByRole("dialog", { name: "board" });
    expect(board).toContainElement(screen.getByRole("button", { name: "Undo" }));
    press("Undo");
    expect(undo).toHaveBeenCalledOnce();
    expect(screen.queryByText("Removed")).not.toBeInTheDocument();
  });

  it("stays its 8 seconds in all, wherever it stands", async () => {
    show();
    press("Say it");
    await pass(5000);
    press("Toggle board");
    await pass(2900);
    expect(message()).toBeInTheDocument();
    await pass(200);
    expect(screen.queryByText("Removed")).not.toBeInTheDocument();
  });

  it("is in one live region, which is there before the message", () => {
    show();
    const regions = () => [
      ...document.querySelectorAll("[aria-live], [role=status], [role=alert]"),
    ];
    const before = regions();
    expect(before).toHaveLength(1);
    press("Toggle board");
    press("Say it");
    press("Say the error");
    expect(regions()).toEqual(before);
    expect(before[0]).toContainElement(message());
  });
});

describe("a message about something that is still moving", () => {
  it("comes when the movement is over", async () => {
    let end = () => {};
    show(() => new Promise<void>((resolve) => (end = resolve)));
    press("Say it");
    await pass(900);
    expect(screen.queryByText("Removed")).not.toBeInTheDocument();
    end();
    await pass(0);
    expect(message()).toBeInTheDocument();
  });

  it("does not wait for ever, and an error does not wait at all", async () => {
    show(() => new Promise(() => {}));
    press("Say the error");
    expect(screen.getByText("It failed")).toBeInTheDocument();
    press("Say it");
    await pass(2400);
    expect(screen.queryByText("Removed")).not.toBeInTheDocument();
    await pass(200);
    expect(message()).toBeInTheDocument();
  });
});
