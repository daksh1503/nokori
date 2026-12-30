"use client";

import { useRef } from "react";

/** After a choice was saved the page is drawn again: the focus goes to what is chosen now. */
export function usePickedFocus<T extends HTMLElement>() {
  const box = useRef<T>(null);
  return {
    box,
    focusPicked: () => {
      window.setTimeout(() =>
        box.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(),
      );
    },
  };
}
