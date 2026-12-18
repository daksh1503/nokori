import { setRequestLocale } from "next-intl/server";

import { AppShell } from "@/components/app-shell";
import { resolveLocale } from "@/i18n/locale";

export default async function AppLayout({ children, params }: LayoutProps<"/[locale]">) {
  setRequestLocale(resolveLocale((await params).locale));
  return <AppShell>{children}</AppShell>;
}
