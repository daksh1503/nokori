import { render, type RenderOptions } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement } from "react";

import { ToastProvider } from "@/components/ui/toast";
import type { ApiClient, ShiftCheck, Window } from "@/lib/api";
import { DataProvider, QueryCache } from "@/lib/query";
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

/** Renders inside i18n, a data provider with a fake API client, and toasts. */
export function renderApp(ui: ReactElement, api: Partial<ApiClient> = {}) {
  const cache = new QueryCache();
  const result = render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Tokyo">
      <DataProvider api={api as ApiClient} cache={cache}>
        <ToastProvider>{ui}</ToastProvider>
      </DataProvider>
    </NextIntlClientProvider>,
  );
  return { ...result, cache };
}

export function windowOf(totalMinutes: number, start = "2026-12-15", end = "2026-12-21"): Window {
  return {
    start,
    end,
    classMinutes: totalMinutes,
    totalMinutes,
    isCrossover: false,
    status: "ok",
    binding: {
      rule: "class_window_cap",
      capMinutes: 1680,
      usedMinutes: totalMinutes,
      remainingMinutes: 1680 - totalMinutes,
      bufferLeftMinutes: 1590 - totalMinutes,
      status: "ok",
    },
    caps: [],
    days: [],
  };
}

/** A check result for the SPEC's rolling example (26h used, 1h 30m buffer). */
export function checkOf(proposedMinutes: number, extra: Partial<ShiftCheck> = {}): ShiftCheck {
  const used = 26 * 60 + proposedMinutes;
  const remaining = 1680 - used;
  const status = remaining < 0 ? "over" : remaining <= 90 ? "caution" : null;
  return {
    safe: remaining >= 0,
    proposedMinutes,
    maxSafeMinutes: 30,
    legalMaxMinutes: 120,
    safetyBufferMinutes: 90,
    issues: status
      ? [
          {
            rule: "class_window_cap",
            windowStart: "2026-12-15",
            windowEnd: "2026-12-21",
            capMinutes: 1680,
            usedMinutes: used,
            remainingMinutes: remaining,
            status,
            overByMinutes: Math.max(0, -remaining),
            intoBufferMinutes: Math.max(0, 90 - remaining),
            preExisting: false,
          },
        ]
      : [],
    busiestBefore: windowOf(26 * 60),
    busiestAfter: windowOf(used),
    tightest: {
      windowStart: "2026-12-15",
      windowEnd: "2026-12-21",
      meter: windowOf(used).binding,
    },
    overlaps: [],
    nextSafeDate: null,
    ...extra,
  };
}
