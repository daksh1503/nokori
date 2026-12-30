"use client";

import { useEffect, useEffectEvent } from "react";

import type { Thing } from "./room-scene";

/** Other screens link to these: /settings#jobs opens the jobs. */
const ANCHORS: readonly Thing[] = ["permit", "jobs", "vacations", "limits"];

const thingInHash = (): Thing | null =>
  ANCHORS.find((thing) => window.location.hash === `#${thing}`) ?? null;

/** Takes the name of the box out of the address once it is closed, so the same link works again. */
export function clearAnchor(): void {
  if (thingInHash()) {
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }
}

/** Opens the box a link asked for, now or while the room is on the screen. */
export function useAnchor(open: (thing: Thing) => void): void {
  const look = useEffectEvent(() => {
    const thing = thingInHash();
    if (thing) open(thing);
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
