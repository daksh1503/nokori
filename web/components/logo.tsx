import { useTranslations } from "next-intl";

/** The gauge ring on its own. */
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle
        cx="16"
        cy="16"
        r="12"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeWidth="5"
      />
      <circle
        cx="16"
        cy="16"
        r="12"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray="52 76"
        transform="rotate(-90 16 16)"
      />
    </svg>
  );
}

/** The Nokori wordmark: a small gauge ring and the name, with 残り in Japanese. */
export function Logo({ className = "" }: { className?: string }) {
  const t = useTranslations("Common");
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight ${className}`}>
      <LogoMark className="size-7" />
      <span className="text-lg">{t("appName")}</span>
      <span lang="ja" className="text-sm font-medium opacity-70">
        {t("appNameJa")}
      </span>
    </span>
  );
}
