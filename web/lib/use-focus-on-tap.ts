"use client";

import { useEffect } from "react";

/**
 * Safari does not give a button the focus when it is tapped or clicked; every
 * other browser does. Without it a sheet does not know what opened it, and the
 * focus cannot go back there. A field that has the focus keeps it.
 */
export function useFocusOnTap() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const key = e.target instanceof Element ? e.target.closest<HTMLElement>("button, a") : null;
      const now = document.activeElement;
      if (key && key !== now && (!now || now.contains(key))) key.focus({ preventScroll: true });
    };
    // before the click does anything
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);
}
