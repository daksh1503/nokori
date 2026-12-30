import { setRequestLocale } from "next-intl/server";

import { Onboarding } from "@/components/onboarding";
import { resolveLocale } from "@/i18n/locale";
import { pageTitle } from "@/lib/page-title";

export const generateMetadata = pageTitle("onboarding");

export default async function OnboardingPage({ params }: PageProps<"/[locale]/onboarding">) {
  setRequestLocale(resolveLocale((await params).locale));
  return <Onboarding />;
}
