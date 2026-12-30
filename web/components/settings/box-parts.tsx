"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";

/** "Saved", for eyes and for screen readers. The region stays, only the word comes and goes. */
export function SavedNote({ show, children }: { show: boolean; children?: ReactNode }) {
  const t = useTranslations("Settings");
  return (
    <span role="status" className="flex-1 font-bold text-status-ok in-[.flex-col]:empty:-mt-4">
      {show ? (
        <span className="inline-flex items-center gap-1.5">
          <PixelIcon name="check" />
          <span>{children ?? t("saved")}</span>
        </span>
      ) : null}
    </span>
  );
}

/** Why something did not work, when no field can be blamed. */
export function Refused({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex gap-1.5 font-bold text-status-over">
      <PixelIcon name="alert" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** After a save that did not work: to the first field with a reason under it. */
export function goToProblem(form: HTMLFormElement): void {
  window.setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}

/** The last row of a form: what happened, and the one main action. */
export function SaveRow({
  saved,
  unsaved = false,
  busy,
  children,
}: {
  saved: boolean;
  /** Something is being tried and shown, but not saved. */
  unsaved?: boolean;
  busy: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <SavedNote show={saved} />
      {unsaved && !saved ? <span className="font-bold">{t("notSaved")}</span> : null}
      {children}
      <Button type="submit" busy={busy ? tc("saving") : undefined}>
        {tc("save")}
      </Button>
    </div>
  );
}

/** From one entry back to the list. Asks first when something typed would be lost. */
export function BackToList({
  label,
  unsaved,
  onBack,
}: {
  label: string;
  unsaved: boolean;
  onBack: () => void;
}) {
  const t = useTranslations("Sheet");
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  // Scrolls there: the form before it may have been longer.
  useEffect(() => button.current?.focus(), []);
  if (asking) {
    return (
      <Confirm
        title={t("leaveTitle")}
        yes={t("leave")}
        no={t("stay")}
        danger={false}
        onNo={() => setAsking(false)}
        onYes={onBack}
      >
        <p>{t("leaveBody")}</p>
      </Confirm>
    );
  }
  return (
    <Button
      ref={button}
      variant="ghost"
      className="self-start"
      onClick={() => (unsaved ? setAsking(true) : onBack())}
    >
      <PixelIcon name="back" />
      {label}
    </Button>
  );
}
