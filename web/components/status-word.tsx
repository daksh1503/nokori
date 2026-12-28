import { useTranslations } from "next-intl";

import { PixelIcon } from "@/components/pixel-icon";
import type { Status } from "@/lib/api";
import type { IconName } from "@/lib/icons";

/** Status colours for words. Use them only with words that say the status. */
export const statusText: Record<Status, string> = {
  ok: "text-status-ok",
  caution: "text-status-caution",
  over: "text-status-over",
};
const icons: Record<Status, IconName> = { ok: "check", caution: "alert", over: "stop" };

/** A status in a sign, a word and a colour, never in colour alone. */
export function StatusWord({
  status,
  children,
  className = "",
}: {
  status: Status;
  /** More exact words than the status itself, such as "1h over the limit". */
  children?: React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("Status");
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-bold ${statusText[status]} ${className}`}
    >
      <PixelIcon name={icons[status]} />
      <span>{children ?? t(status)}</span>
    </span>
  );
}
