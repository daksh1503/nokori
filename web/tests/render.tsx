import { render, type RenderOptions } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";

import messages from "@/messages/en.json";

/** Renders a component inside the English i18n provider, like the real app. */
export function renderWithIntl(ui: ReactElement, options?: RenderOptions) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Tokyo">
      {ui}
    </NextIntlClientProvider>,
    options,
  );
}
