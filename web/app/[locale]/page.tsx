import { setRequestLocale } from "next-intl/server";

import { Landing } from "@/components/landing";
import { LogoPicture } from "@/components/landing/logo-picture";
import { resolveLocale } from "@/i18n/locale";

export default async function LandingPage({ params }: PageProps<"/[locale]">) {
  setRequestLocale(resolveLocale((await params).locale));
  return <Landing logo={<LogoPicture />} />;
}
