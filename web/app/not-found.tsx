import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { NothingHere } from "@/components/frame/nothing-here";
import { routing } from "@/i18n/routing";

import LocaleLayout from "./[locale]/layout";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: routing.defaultLocale, namespace: "NotFound" });
  return { title: t("title") };
}

/**
 * Every address that does not exist (404.html in the static export). The root
 * layout has no <html>, so this page brings the one of the default language.
 */
export default function NotFound() {
  return (
    <LocaleLayout params={Promise.resolve({ locale: routing.defaultLocale })}>
      <NothingHere />
    </LocaleLayout>
  );
}
