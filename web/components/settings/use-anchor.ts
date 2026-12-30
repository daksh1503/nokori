"use client";

import { useEffect, useEffectEvent } from "react";

import type { Thing } from "./things";

/** Other screens link to these: /settings#jobs opens the jobs. */
const ANCHORS: readonly Thing[] = ["permit", "jobs", "vacations", "limits"];

const thingInHash = (): Thing | null =>
  ANCHORS.find((thing) => window.location.hash === `#${thing}`) ?? null;

/** Opens the box a link asked for, now or while the room is on the screen. */
export function useAnchor(open: (thing: Thing) => void): void {
  const look = useEffectEvent(() => {
    const thing = thingInHash();
    if (!thing) return;
    // Out of the address before the box makes its own entry in the history: closing the
    // box goes one step back, and there the name would open it again.
    window.history.replaceState(window.history.state, "", window.location.pathname);
    open(thing);
  });
  useEffect(() => {
    // Not while React is still busy with the change of address.
    let timer = 0;
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => look());
    };
    soon();
    // A link made by the router changes the address without a hashchange event.
    const { navigation } = window as { navigation?: EventTarget };
    window.addEventListener("hashchange", soon);
    navigation?.addEventListener("currententrychange", soon);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", soon);
      navigation?.removeEventListener("currententrychange", soon);
    };
  }, []);
}
