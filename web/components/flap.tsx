"use client";

import { useEffect, useState } from "react";

/*
 * A split-flap display, like a station departure board (SPEC §9.1). On its
 * first appearance each digit flips through a few numbers before landing,
 * left to right. It is aria-hidden: the caller puts the same text in words
 * for screen readers.
 */

function Tile({
  ch,
  index,
  animate,
  tone,
}: {
  ch: string;
  index: number;
  animate: boolean;
  tone: string;
}) {
  // [glyph, step] while flipping; null once landed (shows `ch`).
  const [flip, setFlip] = useState<[string, number] | null>(animate ? ["", 0] : null);

  useEffect(() => {
    if (!animate) return;
    const flips = 4 + index * 2;
    const ids = Array.from({ length: flips }, (_, k) =>
      window.setTimeout(
        () => setFlip(k === flips - 1 ? null : [String((k * 7 + index * 3 + 1) % 10), k]),
        260 + k * 75,
      ),
    );
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [animate, ch, index]);

  const glyph = flip ? flip[0] : ch;
  return (
    <span
      className={`relative grid h-[46px] w-[34px] place-items-center overflow-hidden rounded-[8px] bg-[linear-gradient(#262b30_0_50%,#1d2125_50%_100%)] text-[28px] font-extrabold tabular-nums shadow-[0_3px_0_rgb(0_0_0/0.7),inset_0_1px_0_rgb(255_255_255/0.07)] [perspective:240px] ${tone}`}
    >
      <span
        key={flip ? `f${flip[1]}` : "landed"}
        className={`origin-center ${animate ? "animate-[flap_110ms_ease-out]" : ""}`}
      >
        {glyph}
      </span>
      {/* The hinge between the two flaps. */}
      <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-black/75" />
      <span className="absolute top-1/2 left-0 h-2 w-[3px] -translate-y-1/2 rounded-r-full bg-black/80" />
      <span className="absolute top-1/2 right-0 h-2 w-[3px] -translate-y-1/2 rounded-l-full bg-black/80" />
    </span>
  );
}

export function Flap({
  text,
  animate,
  tone = "text-board-ink",
}: {
  text: string;
  animate: boolean;
  tone?: string;
}) {
  // Only digits sit on flaps; units ("h", "m") are printed beside them, as
  // on a real board.
  return (
    <span aria-hidden="true" className="inline-flex items-end gap-[3px] align-middle">
      {[...text].map((ch, i) =>
        /\d/.test(ch) ? (
          <Tile key={i} ch={ch} index={i} animate={animate} tone={tone} />
        ) : ch === " " ? (
          <span key={i} className="w-1.5" />
        ) : (
          <span key={i} className={`mr-0.5 mb-1 ml-px text-lg font-extrabold ${tone}`}>
            {ch}
          </span>
        ),
      )}
    </span>
  );
}
