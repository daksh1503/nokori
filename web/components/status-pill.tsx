import { AlertOctagon, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";

import type { Status } from "@/lib/api";

const styles: Record<Status, string> = {
  ok: "bg-accent-soft text-accent-strong",
  caution: "bg-caution-soft text-caution",
  over: "bg-over-soft text-over",
};
const icons = { ok: CheckCircle2, caution: AlertTriangle, over: AlertOctagon };

/** Status as colour, icon and words (never colour alone). */
export function StatusPill({
  status,
  short = false,
  className = "",
}: {
  status: Status;
  /** On phones only the sign is drawn; the words stay for screen readers. */
  short?: boolean;
  className?: string;
}) {
  const t = useTranslations("Status");
  const Icon = icons[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2 text-xs font-semibold whitespace-nowrap ${short ? "max-sm:p-1.5" : ""} ${styles[status]} ${className}`}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span className={short ? "max-sm:sr-only" : ""}>{t(status)}</span>
    </span>
  );
}

export const statusText: Record<Status, string> = {
  ok: "text-accent-strong",
  caution: "text-caution",
  over: "text-over",
};

export const statusBg: Record<Status, string> = {
  ok: "bg-accent",
  caution: "bg-caution-mark",
  over: "bg-over",
};
