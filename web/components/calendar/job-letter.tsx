import { css, jobInk, normalizeHex } from "@/lib/pixel/px";

export const letterOf = (name: string): string => name.trim().charAt(0).toUpperCase();

const paint = (color: string) => ({ background: normalizeHex(color), color: css(jobInk(color)) });

/** The letter of a job on its colour, one line high, before a time. */
export function LetterChip({ color, letter }: { color: string; letter: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-3 w-3.5 shrink-0 items-center justify-center text-[12px] leading-3 font-bold"
      style={paint(color)}
    >
      {letter}
    </span>
  );
}

/** The sign of a job as it stands on its shops: its colour and first letter, then the full name. */
export function JobLetter({ color, name }: { color: string; name: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span
        aria-hidden="true"
        className="inline-flex size-6 shrink-0 items-center justify-center border-2 border-line text-label font-bold"
        style={paint(color)}
      >
        {letterOf(name)}
      </span>
      <span className="min-w-0 wrap-anywhere">{name}</span>
    </span>
  );
}
