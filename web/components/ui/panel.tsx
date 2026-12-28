import type { ButtonHTMLAttributes, HTMLAttributes } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import type { IconName } from "@/lib/icons";

/** The text box: every fact and action of a screen stands in one of these. */
export function Panel({ className = "", ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={`panel ${className}`} {...rest} />;
}

/** Paper to read from: flat, with a pin. For something to press, use SlipButton. */
export function Slip({ className = "", ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`slip ${className}`} {...rest} />;
}

/** The look of a slip that can be pressed, for links that act like one. */
export const slipClass = (extra = "") => `slip-key ${extra}`;

/**
 * A slip that can be pressed: a shift to open, a choice, a row of Settings.
 * `aria-pressed` shows it picked. The icon says what happens: "right" opens.
 */
export function SlipButton({
  icon = "right",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName | null }) {
  return (
    <button type="button" className={slipClass(className)} {...rest}>
      <span className="min-w-0 flex-1">{children}</span>
      {icon ? <PixelIcon name={icon} /> : null}
    </button>
  );
}

/** Reading text on the sky or in front of a drawing. */
export function Plate({ className = "", ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`plate ${className}`} {...rest} />;
}

type SignTone = "wood" | "blue" | "snow" | "tag" | "picked";
const tones: Record<SignTone, string> = {
  wood: "",
  blue: "sign-blue",
  snow: "sign-snow",
  tag: "sign-tag",
  picked: "sign-picked",
};

/** A small flat board that names a thing in the street. Never a control. */
export function Sign({
  tone = "wood",
  className = "",
  ...rest
}: HTMLAttributes<HTMLSpanElement> & { tone?: SignTone }) {
  return <span className={`sign ${tones[tone]} ${className}`} {...rest} />;
}
