"use client";

import { useTranslations } from "next-intl";

import { useEndedSession } from "@/lib/session";

/** At the way in: why someone who was in the app, or wanted to go there, stands here now. */
export function SessionEnded() {
  const t = useTranslations("Session");
  const ended = useEndedSession();
  if (!ended) return null;
  return (
    <p role="status" className="font-bold text-status-caution">
      {t(`ended.${ended}`)}
    </p>
  );
}
