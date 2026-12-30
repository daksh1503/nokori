import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { Confirm } from "@/components/ui/confirm";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

import { renderApp } from "../render";

function Page({ unsaved }: { unsaved: boolean }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  return (
    <>
      <button onClick={() => setOpen(true)}>open it</button>
      <button
        onClick={() =>
          toast({ kind: "success", message: "Added", action: { label: "Undo", run: () => {} } })
        }
      >
        message
      </button>
      <button onClick={() => toast({ kind: "error", message: "Not saved" })}>failure</button>
      <h1>The street</h1>
      <Sheet open={open} onOpenChange={setOpen} title="A sheet" unsaved={unsaved}>
        <input aria-label="Note" />
      </Sheet>
    </>
  );
}

describe("Sheet", () => {
  it("gives the focus back to what opened it", async () => {
    const user = userEvent.setup();
    renderApp(<Page unsaved={false} />);
    await user.click(screen.getByRole("button", { name: "open it" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: "open it" })).toHaveFocus());
  });

  it("asks before it closes over unsaved words, and Escape goes back to them", async () => {
    const user = userEvent.setup();
    renderApp(<Page unsaved />);
    await user.click(screen.getByRole("button", { name: "open it" }));
    await user.type(screen.getByLabelText("Note"), "exam");
    await user.keyboard("{Escape}");
    expect(screen.getByText("Close without saving?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep writing" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByText("Close without saving?")).toBeNull();
    expect(screen.getByLabelText("Note")).toHaveValue("exam");
    expect(screen.getByLabelText("Note")).toHaveFocus();
  });

  it("gives the focus back to the field after 'Keep writing'", async () => {
    const user = userEvent.setup();
    renderApp(<Page unsaved />);
    await user.click(screen.getByRole("button", { name: "open it" }));
    await user.type(screen.getByLabelText("Note"), "exam");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Keep writing" }));
    expect(screen.getByLabelText("Note")).toHaveFocus();
  });

  it("stays open when a message over it is pressed", async () => {
    const user = userEvent.setup();
    renderApp(<Page unsaved={false} />);
    await user.click(screen.getByRole("button", { name: "open it" }));
    await user.type(screen.getByLabelText("Note"), "exam");
    fireEvent.click(screen.getByText("message"));
    const undo = screen.getByRole("button", { name: "Undo", hidden: true });
    fireEvent.pointerDown(undo);
    fireEvent.click(undo);
    await waitFor(() => expect(screen.queryByText("Added")).toBeNull());
    expect(screen.getByLabelText("Note")).toHaveValue("exam");
  });

  it("clears an older message off its keys when it opens, but never an error", async () => {
    const user = userEvent.setup();
    renderApp(<Page unsaved={false} />);
    await user.click(screen.getByRole("button", { name: "failure" }));
    await user.click(screen.getByRole("button", { name: "message" }));
    expect(screen.getByText("Added")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "open it" }));
    await waitFor(() => expect(screen.queryByText("Added")).toBeNull());
    expect(screen.getByText("Not saved")).toBeInTheDocument();
  });
});

describe("a message", () => {
  it("leaves the focus on the heading when its own key had it", async () => {
    const user = userEvent.setup();
    renderApp(<Page unsaved={false} />);
    await user.click(screen.getByRole("button", { name: "message" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "The street" })).toHaveFocus());
  });
});

describe("the browser's Back", () => {
  const address = () => window.location.href;
  const settled = () => act(() => new Promise((r) => setTimeout(r, 60)));
  const back = async () => {
    act(() => window.history.back());
    await settled();
  };
  const isMarked = () => JSON.stringify(window.history.state ?? {}).includes("nokoriLayers");

  it("closes the sheet and stays on the page", async () => {
    const user = userEvent.setup();
    renderApp(<Page unsaved={false} />);
    const before = address();
    await user.click(screen.getByRole("button", { name: "open it" }));
    await settled();
    expect(isMarked()).toBe(true);
    await back();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(address()).toBe(before);
    expect(isMarked()).toBe(false);
  });

  it("leaves no dead entry when the sheet was closed by its key", async () => {
    const user = userEvent.setup();
    window.history.pushState({ page: "earlier" }, "");
    window.history.pushState({ page: "this one" }, "");
    renderApp(<Page unsaved={false} />);
    await user.click(screen.getByRole("button", { name: "open it" }));
    await settled();
    await user.click(screen.getByRole("button", { name: "Close" }));
    await settled();
    expect(window.history.state).toEqual({ page: "this one" });
    await back();
    expect(window.history.state).toEqual({ page: "earlier" });
  });

  it("asks before it closes over unsaved words, and once more goes back to them", async () => {
    const user = userEvent.setup();
    renderApp(<Page unsaved />);
    await user.click(screen.getByRole("button", { name: "open it" }));
    await user.type(screen.getByLabelText("Note"), "exam");
    await settled();
    await back();
    expect(screen.getByText("Close without saving?")).toBeInTheDocument();
    await back();
    expect(screen.queryByText("Close without saving?")).toBeNull();
    expect(screen.getByLabelText("Note")).toHaveValue("exam");
    expect(screen.getByLabelText("Note")).toHaveFocus();
  });
});

describe("a question inside a sheet", () => {
  function Asking({ onClose }: { onClose: () => void }) {
    const [asked, setAsked] = useState(false);
    return (
      <Sheet open onOpenChange={onClose} title="A sheet">
        <button onClick={() => setAsked(true)}>remove</button>
        {asked ? (
          <Confirm
            title="Remove it?"
            yes="Yes"
            no="Keep"
            onYes={() => {}}
            onNo={() => setAsked(false)}
          />
        ) : null}
      </Sheet>
    );
  }

  it.each(["Escape", "Back"])("%s closes only the question", async (way) => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderApp(<Asking onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "remove" }));
    await act(() => new Promise((r) => setTimeout(r, 60)));
    if (way === "Escape") await user.keyboard("{Escape}");
    else act(() => window.history.back());
    await waitFor(() => expect(screen.queryByText("Remove it?")).toBeNull());
    expect(onClose).not.toHaveBeenCalled();
  });
});
