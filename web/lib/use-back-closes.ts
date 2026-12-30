import { useEffect, useEffectEvent } from "react";
import { flushSync } from "react-dom";

/*
 * The browser's Back closes what lies on top: a sheet, a full-screen dialog, a
 * question. Each of them has one entry in the history, with the same address;
 * Back takes the entry away, and the layer goes with it. A layer closed any
 * other way takes its entry along, so that none is left to go back to without
 * anything happening.
 *
 * `history.pushState` without an address is made for this: the Next router
 * copies its own state into the entry and stays where it is.
 */

type Layer = { close: () => void };

/** What is open, the top one last. There is one history, so there is one list. */
const layers: Layer[] = [];
/** Entries without a layer: a sheet that comes back when the one before it closes. */
let kept = 0;

const KEY = "nokoriLayers";
/** Entries for layers at the address `place`, up to where the browser is now. */
let entries = 0;
let place = "";
/** `history.go()` answers later; until then nothing is counted. */
let isGoing = false;
let isWaiting = false;
let isListening = false;
let afterwards: (() => void) | null = null;

const wanted = () => layers.length + kept;

function countHere(): void {
  const state: unknown = window.history.state;
  const n = state && typeof state === "object" ? (state as Record<string, unknown>)[KEY] : 0;
  entries = typeof n === "number" ? n : 0;
  place = window.location.href;
}

/** Closes the top layer, or lets it ask first. The same for Back and for Escape. */
export function closeTopLayer(): void {
  const top = layers.at(-1);
  if (top) flushSync(() => top.close());
}

function onPopState(e: PopStateEvent): void {
  countHere();
  if (isGoing) {
    isGoing = false;
    // Our own step, to the same page. The router would take it for a visit and
    // drop another page that is being opened just now.
    e.stopImmediatePropagation();
  } else if (wanted() > entries) closeTopLayer();
  settle();
}

/** Once for all changes of one moment, because one sheet may give way to another. */
function settle(): void {
  if (isWaiting) return;
  isWaiting = true;
  queueMicrotask(() => {
    isWaiting = false;
    // Another page or step: what was counted before does not lie under this one.
    if (window.location.href !== place) {
      isGoing = false;
      countHere();
    }
    if (!isGoing) even();
  });
}

function even(): void {
  const tooMany = entries - wanted();
  if (tooMany > 0) {
    isGoing = true;
    window.history.go(-tooMany);
    return;
  }
  while (entries < wanted()) {
    entries += 1;
    window.history.pushState({ [KEY]: entries }, "");
  }
  const next = afterwards;
  afterwards = null;
  next?.();
}

function listen(): void {
  if (isListening) return;
  isListening = true;
  // After loading the page again the entry is still there, but nothing is open.
  countHere();
  // "capture": before the router hears of it
  window.addEventListener("popstate", onPopState, true);
}

/**
 * While `isOpen`, Back calls `close` instead of leaving the page. `close` may
 * ask first and stay open: then the entry is put back.
 */
export function useBackCloses(isOpen: boolean, close: () => void): void {
  const onBack = useEffectEvent(close);
  useEffect(() => {
    listen();
    settle();
    if (!isOpen) return;
    const layer = { close: () => onBack() };
    layers.push(layer);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      settle();
    };
  }, [isOpen]);
}

/** While `isKept`, one more Back: closing the top layer opens another one again. */
export function useBackEntry(isKept: boolean): void {
  useEffect(() => {
    if (!isKept) return;
    kept += 1;
    settle();
    return () => {
      kept -= 1;
      settle();
    };
  }, [isKept]);
}

export const isAnyLayerOpen = (): boolean => layers.length > 0;

/**
 * Goes on once the layers that closed have taken their entries away. Another
 * page asked for before that would be lost: the browser's step back comes later.
 */
export function afterLayers(next: () => void): void {
  afterwards = next;
  settle();
}

/**
 * Closes everything, takes the entries away and then goes on, for example to
 * another page. When one of them has to ask first, it stays and nothing goes on.
 */
export function leaveLayers(next: () => void): void {
  for (let top = layers.at(-1); top; top = layers.at(-1)) {
    closeTopLayer();
    if (layers.includes(top)) return;
  }
  afterLayers(next);
}
