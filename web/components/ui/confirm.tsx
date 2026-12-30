"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { useBackCloses } from "@/lib/use-back-closes";

import { Button } from "./button";

/**
 * The last question before something goes: what will happen, then the two ways.
 * It takes the place of the buttons that asked for it, and the safe way has the
 * focus. Escape in a sheet and the browser's Back are the safe way too. `danger`
 * is only for removing.
 */
export function Confirm({
  title,
  children,
  yes,
  no,
  onYes,
  onNo,
  busy,
  danger = true,
}: {
  title: ReactNode;
  children?: ReactNode;
  yes: ReactNode;
  no: ReactNode;
  onYes: () => void;
  onNo: () => void;
  busy?: string;
  danger?: boolean;
}) {
  const safe = useRef<HTMLButtonElement>(null);
  useEffect(() => safe.current?.focus(), []);
  useBackCloses(true, () => {
    if (!busy) onNo();
  });
  return (
    <div role="group" className="flex w-full flex-col gap-2">
      <p className="font-bold" role="alert">
        {title}
      </p>
      {children}
      <div className="flex flex-wrap justify-end gap-2">
        <Button ref={safe} variant="secondary" onClick={onNo}>
          {no}
        </Button>
        <Button variant={danger ? "danger" : "primary"} busy={busy} onClick={onYes}>
          {yes}
        </Button>
      </div>
    </div>
  );
}
