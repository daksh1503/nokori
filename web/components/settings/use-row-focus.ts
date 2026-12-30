"use client";

import { useEffect, useRef } from "react";

/**
 * Where the focus goes when a form gives way to the list it was opened from: to
 * the row it was about, or to the new row as soon as the list has it, and until
 * then to the key that adds one. Rows carry `data-row`, that key `data-add`.
 */
export function useRowFocus<T extends HTMLElement>(ids: string[] | undefined) {
  const box = useRef<T>(null);
  const wanted = useRef<{ id: string | null; known: string[]; at: Element } | null>(null);

  // Whoever goes on by hand is not called back.
  useEffect(() => {
    const letGo = () => {
      wanted.current = null;
    };
    window.addEventListener("pointerdown", letGo, true);
    window.addEventListener("keydown", letGo, true);
    return () => {
      window.removeEventListener("pointerdown", letGo, true);
      window.removeEventListener("keydown", letGo, true);
    };
  }, []);

  // After every render: a new row comes with the next answer, a removed one goes with it.
  useEffect(() => {
    const want = wanted.current;
    const list = box.current;
    if (!want || !list || !ids) return;
    const now = document.activeElement ?? document.body;
    // The sheet itself takes the focus when the form in it goes away.
    const isLost = now === document.body || now.matches("[data-sheet]");
    if (!isLost && now !== want.at) {
      wanted.current = null;
      return;
    }
    const id = want.id ?? ids.find((i) => !want.known.includes(i));
    const row = [...list.querySelectorAll<HTMLElement>("[data-row]")].find(
      (el) => el.dataset.row === id,
    );
    const goal = row ?? list.querySelector<HTMLElement>("[data-add]");
    if (!goal || goal === now) return;
    want.at = goal;
    goal.focus();
  });

  return {
    box,
    /** Call it when the form closes: with the id of its row, or null for a new one. */
    giveBack: (id: string | null) => {
      wanted.current = { id, known: ids ?? [], at: document.body };
    },
  };
}
