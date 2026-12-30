import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { resolveLocale } from "./locale";

type Page = "home" | "calendar" | "settings" | "onboarding";

/** A page's own title ("Calendar · Nokori"), which is also what a screen reader hears on arrival. */
export const titled =
  (page: Page) =>
  async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => {
    const locale = resolveLocale((await params).locale);
    const t = await getTranslations({ locale, namespace: "Metadata" });
    return { title: t("page", { page: t(page) }) };
  };
