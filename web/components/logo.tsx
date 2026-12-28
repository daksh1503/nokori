import { useTranslations } from "next-intl";

import { Onigiri } from "@/components/onigiri";

/** The Nokori wordmark: the rice ball, the name in Town 16 and 残り beside it. */
export function Logo({ className = "" }: { className?: string }) {
  const t = useTranslations("Common");
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <Onigiri dot={2} />
      <span className="[--u:2px] town">{t("appName")}</span>
      <span lang="ja" className="text-read">
        {t("appNameJa")}
      </span>
    </span>
  );
}
