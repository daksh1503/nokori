"use client";

import { useId, type ReactNode } from "react";

/**
 * A segmented control built on native radio buttons (keyboard arrows and
 * screen readers work as for any radio group).
 */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
  iconOnly = false,
}: {
  label: ReactNode;
  value: T;
  options: { value: T; label: ReactNode; icon?: ReactNode }[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
  /** Show only each option's icon; its label stays for screen readers. */
  iconOnly?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-1.5 text-sm font-medium"}>{label}</legend>
      <div className="flex rounded-xl bg-surface p-1">
        {options.map((o) => (
          <label
            key={o.value}
            className={`relative flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg ${iconOnly ? "min-w-11 px-0" : "px-3"} text-sm font-semibold text-muted transition-colors has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:outline-3 has-focus-visible:outline-accent`}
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
    </fieldset>
  );
}
