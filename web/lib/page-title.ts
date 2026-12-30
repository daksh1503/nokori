import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { resolveLocale } from "@/i18n/locale";

type Page = "home" | "calendar" | "settings" | "onboarding";

/** The `generateMetadata` of a page: its own name first, as tabs and screen readers cut the end. */
export const pageTitle =
  (page: Page) =>
  async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => {
    const locale = resolveLocale((await params).locale);
    const t = await getTranslations({ locale, namespace: "Metadata" });
    return { title: t("titleOf", { page: t(page) }) };
  };
