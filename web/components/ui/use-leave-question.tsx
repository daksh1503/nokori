"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, type ReactNode } from "react";

import { Confirm } from "./confirm";

/**
 * Asks before something `unsaved` is lost. `leave` is what every way out calls:
 * it leaves, or puts the question; called again while it asks, it goes back to
 * the field or key that had the focus. `question` stands at the foot of the sheet.
 */
export function useLeaveQuestion(
  unsaved: boolean,
  onLeave: () => void,
): { leave: () => void; question: ReactNode; forget: () => void } {
  const t = useTranslations("Sheet");
  const wasOn = useRef<Element | null>(null);
  const [asking, setAsking] = useState(false);
  const keepWriting = () => {
    setAsking(false);
    if (wasOn.current instanceof HTMLElement && wasOn.current.isConnected) wasOn.current.focus();
  };
  const leave = () => {
    if (asking) return keepWriting();
    if (!unsaved) return onLeave();
    wasOn.current = document.activeElement;
    setAsking(true);
  };
  const question = asking ? (
    <Confirm
      title={t("leaveTitle")}
      yes={t("leave")}
      no={t("stay")}
      danger={false}
      onNo={keepWriting}
      onYes={onLeave}
    >
      <p>{t("leaveBody")}</p>
    </Confirm>
  ) : null;
  return { leave, question, forget: () => setAsking(false) };
}
