"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { Sheet } from "@/components/ui/sheet";

/** The text box of one setting. It is there only while it is open. */
export function SettingBox({
  title,
  description,
  unsaved,
  onClose,
  children,
}: {
  title: string;
  description?: ReactNode;
  unsaved?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={description}
      unsaved={unsaved}
    >
      <div className="flex flex-col gap-4">{children}</div>
    </Sheet>
  );
}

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
  busy,
  children,
}: {
  saved: boolean;
  busy: boolean;
  children?: ReactNode;
}) {
  const tc = useTranslations("Common");
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <SavedNote show={saved} />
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
  useEffect(() => button.current?.focus({ preventScroll: true }), []);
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
