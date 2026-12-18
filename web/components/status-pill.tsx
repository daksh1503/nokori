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
export function StatusPill({ status, className = "" }: { status: Status; className?: string }) {
  const t = useTranslations("Status");
  const Icon = icons[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status]} ${className}`}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {t(status)}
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
