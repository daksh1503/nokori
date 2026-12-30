"use client";

import { useId, type ReactNode } from "react";

/**
 * A segmented control built on native radio buttons (keyboard arrows and
 * screen readers work as for any radio group). The thumb glides to the
 * chosen option with a transform, so nothing re-lays out.
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
  iconOnly = false,
  vertical = false,
  tone = "page",
}: {
  label: ReactNode;
  value: T;
  options: { value: T; label: ReactNode; icon?: ReactNode }[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
  /** Show only each option's icon; its label stays for screen readers. */
  iconOnly?: boolean;
  vertical?: boolean;
  /** "sky": on the sky, in white ink. "rail": the same on the desktop rail. */
  tone?: "page" | "sky" | "rail";
}) {
  const name = useId();
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const rail = tone === "rail";
  const sky = tone === "sky" || rail;
  const share = `${100 / options.length}%`;
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-1.5 text-sm font-medium"}>{label}</legend>
      <div
        className={`rounded-[14px] p-1 forced-color-adjust-none ${rail ? "bg-rail-well ring-1 ring-rail-line" : sky ? "bg-black/25 ring-1 ring-white/12" : "bg-surface"}`}
      >
        <div className={`relative grid ${vertical ? "" : "auto-cols-fr grid-flow-col"}`}>
          <span
            aria-hidden="true"
            className={`absolute top-0 left-0 rounded-[10px] transition-transform duration-200 ease-(--ease-out) ${
              sky ? "bg-white" : "bg-foreground"
            }`}
            style={
              vertical
                ? { width: "100%", height: share, transform: `translateY(${index * 100}%)` }
                : { height: "100%", width: share, transform: `translateX(${index * 100}%)` }
            }
          />
          {options.map((o) => (
            <label
              key={o.value}
              className={`relative flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] text-sm font-semibold transition-colors duration-150 has-focus-visible:outline-3 ${
                iconOnly ? "min-w-11" : "px-4"
              } ${
                rail
                  ? "text-rail-switch has-checked:text-deck has-focus-visible:outline-offset-2 has-focus-visible:outline-rail-ink"
                  : sky
                    ? "text-deck-muted has-checked:text-deck has-focus-visible:outline-offset-2 has-focus-visible:outline-white"
                    : "text-muted has-checked:text-background has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={value === o.value}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              {o.icon}
              {iconOnly ? <span className="sr-only">{o.label}</span> : o.label}
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
