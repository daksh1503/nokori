import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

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
  });

  it("stays open when a message over it is pressed", async () => {
    const user = userEvent.setup();
    renderApp(<Page unsaved={false} />);
    await user.click(screen.getByRole("button", { name: "message" }));
    await user.click(screen.getByRole("button", { name: "open it" }));
    await user.type(screen.getByLabelText("Note"), "exam");
    const undo = screen.getByRole("button", { name: "Undo", hidden: true });
    fireEvent.pointerDown(undo);
    fireEvent.click(undo);
    await waitFor(() => expect(screen.queryByText("Added")).toBeNull());
    expect(screen.getByLabelText("Note")).toHaveValue("exam");
  });
});
