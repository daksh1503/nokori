import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Landing } from "@/components/landing";
import messages from "@/messages/en.json";

import { renderWithIntl } from "../render";

describe("Landing", () => {
  it("shows the headline as the page heading", () => {
    renderWithIntl(<Landing />);
    expect(
      screen.getByRole("heading", { level: 1, name: messages.Landing.headline }),
    ).toBeInTheDocument();
  });

  it("always shows the legal disclaimer", () => {
    renderWithIntl(<Landing />);
    expect(screen.getByText(messages.Common.disclaimer)).toBeInTheDocument();
  });

  it("marks the Japanese app name with lang=ja", () => {
    renderWithIntl(<Landing />);
    expect(screen.getByText(messages.Common.appNameJa)).toHaveAttribute("lang", "ja");
  });
});
