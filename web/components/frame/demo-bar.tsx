"use client";

import { useTranslations } from "next-intl";

import { SignOutButton } from "./sign-out-button";

/** One line above every screen of the demo, 44px high. */
export function DemoBar() {
  const t = useTranslations("Demo");
  return (
    <aside
      aria-label={t("label")}
      className="flex min-h-11 shrink-0 items-center justify-center gap-2 bg-paper px-2 text-ink"
    >
      <p className="min-w-0 text-label sm:text-tight">{t("banner")}</p>
      <SignOutButton className="min-h-11! py-0! text-label sm:text-tight" label={t("leave")} />
    </aside>
  );
}
