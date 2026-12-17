import { useTranslations } from "next-intl";

/** Placeholder landing page. The full page (demo, sign-in, mockup) is Milestone 4. */
export function Landing() {
  const t = useTranslations("Landing");
  const common = useTranslations("Common");

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-semibold tracking-wide text-accent">
        {common("appName")} <span lang="ja">{common("appNameJa")}</span>
      </p>
      <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl">
        {t("headline")}
      </h1>
      <p className="text-lg leading-relaxed text-muted">{t("intro")}</p>
      <p className="rounded-2xl border border-border bg-surface p-4 text-base">{t("comingSoon")}</p>
      <p className="text-sm text-muted">{common("disclaimer")}</p>
    </main>
  );
}
