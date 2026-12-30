"use client";

import { forwardRef, useEffect, type ButtonHTMLAttributes } from "react";

import { announce, unsay } from "@/lib/announce";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary: "btn-primary",
  secondary: "",
  ghost: "btn-ghost",
  danger: "btn-danger",
};

const sizes: Record<Size, string> = { md: "", lg: "btn-lg", icon: "size-12 !p-0 !pb-1" };

/** The look of a button, for links that act like one. */
export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return ["btn", variants[variant], sizes[size], extra].filter(Boolean).join(" ");
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  /** What the button is doing ("Saving…"). It keeps its width and ignores presses. */
  busy?: string;
};

/**
 * A wooden or enamel key, at least 48px high. `primary` is the one main action
 * of a screen; `danger` is only for "Fix" and the last step of removing.
 */
export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  {
    variant = "primary",
    size = "md",
    className = "",
    type = "button",
    busy,
    onClick,
    children,
    ...rest
  },
  ref,
) {
  useEffect(() => {
    if (!busy) return;
    announce(busy);
    return () => unsay(busy);
  }, [busy]);
  return (
    <button
      ref={ref}
      type={busy ? "button" : type}
      className={buttonClass(variant, size, className)}
      aria-busy={busy ? true : undefined}
      aria-disabled={busy ? true : undefined}
      onClick={busy ? undefined : onClick}
      {...rest}
    >
      {busy ? (
        <span className="grid justify-items-center">
          <span className="invisible col-start-1 row-start-1 inline-flex items-center gap-2">
            {children}
          </span>
          <span className="col-start-1 row-start-1 inline-flex items-center gap-2">
            {busy.replace(/…$/, "")}
            <span className="steps3" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </span>
        </span>
      ) : (
        children
      )}
    </button>
  );
});
