import { defineRouting } from "next-intl/routing";

/**
 * Supported locales. Adding a language = add its code here and a
 * messages/<code>.json file.
 */
export const routing = defineRouting({
  locales: ["en"],
  defaultLocale: "en",
  // Static export has no middleware, so every route carries its locale.
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];
