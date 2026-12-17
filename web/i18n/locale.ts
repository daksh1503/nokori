import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";

import { type Locale, routing } from "./routing";

/** Narrows a route's locale param to a supported Locale, or renders 404. */
export function resolveLocale(param: string): Locale {
  if (!hasLocale(routing.locales, param)) {
    notFound();
  }
  return param;
}
