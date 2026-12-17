import { redirect } from "next/navigation";

import { routing } from "@/i18n/routing";

// Static export has no middleware for locale detection, so "/" sends everyone
// to the default locale. In production vercel.json redirects "/" first; this
// client-side redirect is the fallback for other static hosts.
export default function RootPage() {
  redirect(`/${routing.defaultLocale}/`);
}
