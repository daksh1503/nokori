import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { Sheet } from "@/components/ui/sheet";
import { useFocusOnTap } from "@/lib/use-focus-on-tap";

import { renderApp } from "../render";

/** Like a tap in Safari: a click that leaves the focus where it was. */
const tap = (el: HTMLElement) => fireEvent.click(el);

function Page() {
  useFocusOnTap();
  const [open, setOpen] = useState(false);
  return (
    <>
      <h1>The street</h1>
      <input aria-label="Note" />
      <button onClick={() => setOpen(true)}>
        <span>open it</span>
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="A sheet">
        words
      </Sheet>
    </>
  );
}

describe("a tap in Safari", () => {
  it("lets a closed sheet give the focus back to the button that opened it", async () => {
    renderApp(<Page />);
    tap(screen.getByText("open it"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.getByRole("button", { name: "open it" })).toHaveFocus());
  });

  it("does not take the focus out of a field", () => {
    function Plain() {
      useFocusOnTap();
      return (
        <>
          <input aria-label="Note" />
          <button>key</button>
        </>
      );
    }
    render(<Plain />);
    screen.getByLabelText("Note").focus();
    tap(screen.getByRole("button"));
    expect(screen.getByLabelText("Note")).toHaveFocus();
  });
});
