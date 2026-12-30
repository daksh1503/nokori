import type { ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";

/** A choice that stands on a shelf: a drawing with its name tag, one radio button. */
export const shelfChoice =
  "group relative flex min-w-0 cursor-pointer has-focus-visible:z-10 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--ring) has-focus-visible:shadow-[0_0_0_2px_var(--ring-line),0_0_0_7px_var(--ring-line)]";

/**
 * Tab stops once in a group of choices: at the picked one. The dialog looks for its
 * last stop itself, and would take a choice for it that Tab never reaches.
 */
export const tabStop = (isPicked: boolean, hasPicked = true): -1 | undefined =>
  hasPicked && !isPicked ? -1 : undefined;

/** The board the things stand on, from side to side. */
export function Shelf({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 h-[calc(var(--u)*4)] border-y-(length:--u) border-line bg-(--key) ${className}`}
    />
  );
}

/** The name of a thing on the shelf, yellow when it is the picked one. */
export function NameTag({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`sign sign-tag relative min-h-6 min-w-0 justify-center text-center wrap-anywhere group-has-checked:[border-image-source:var(--f-picked)] ${className}`}
    >
      {children}
    </span>
  );
}

/** The tick on the picked thing, for things that do not lift. */
export function Tick() {
  return (
    <span className="absolute right-0 bottom-0 hidden border-2 border-line bg-(--picked) text-(--picked-ink) group-has-checked:block">
      <PixelIcon name="check" />
    </span>
  );
}
