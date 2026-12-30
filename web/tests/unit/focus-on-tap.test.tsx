import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { Providers } from "@/components/providers";
import { Sheet } from "@/components/ui/sheet";
import messages from "@/messages/en.json";

/** Like a tap in Safari: a click that leaves the focus where it was. */
const tap = (el: HTMLElement) => fireEvent.click(el);

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <main>
      <h1>Settings</h1>
      <input aria-label="Note" />
      <button onClick={() => setOpen(true)}>
        <span>open it</span>
      </button>
      <button>plain</button>
      <Sheet open={open} onOpenChange={setOpen} title="A sheet">
        words
      </Sheet>
    </main>
  );
}
const show = () =>
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Tokyo">
      <Providers>
        <Page />
      </Providers>
    </NextIntlClientProvider>,
  );

describe("a tap in Safari", () => {
  it("lets a closed sheet give the focus back to the button that opened it", async () => {
    show();
    tap(screen.getByText("open it"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.getByRole("button", { name: "open it" })).toHaveFocus());
  });

  it("does not take the focus out of a field", () => {
    show();
    screen.getByLabelText("Note").focus();
    tap(screen.getByRole("button", { name: "plain" }));
    expect(screen.getByLabelText("Note")).toHaveFocus();
  });
});
