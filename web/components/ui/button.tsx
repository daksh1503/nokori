import { forwardRef, type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "sky" | "skyGhost";
type Size = "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-foreground hover:bg-accent-strong",
  secondary: "bg-card text-foreground border border-field hover:bg-surface",
  ghost: "text-foreground hover:bg-surface",
  // On the sky: solid white for the main action, glass for the rest.
  sky: "bg-white text-deck hover:bg-white/90 focus-visible:outline-white",
  skyGhost:
    "bg-black/25 text-white ring-1 ring-white/20 hover:bg-black/40 focus-visible:outline-white",
  danger: "bg-card text-over border border-field hover:bg-over-soft",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 px-4 text-sm",
  lg: "min-h-12 px-5 text-base",
  icon: "size-11 justify-center",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-[background-color,border-color,transform] duration-150 ease-(--ease-out) active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 ${variants[variant]} ${sizes[size]} ${extra}`;
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size };

/** A button with a 44px minimum touch target. */
export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = "primary", size = "md", className = "", type = "button", ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...rest} />
  );
});
