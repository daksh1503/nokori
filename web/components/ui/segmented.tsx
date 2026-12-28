"use client";

import { useId, type ReactNode } from "react";

/**
 * Keys side by side; the picked one is yellow and stays down. Built on native
 * radio buttons, so arrow keys and screen readers work as in any radio group.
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
  options: { value: T; label: ReactNode; icon?: ReactNode; disabled?: boolean }[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
  /** Show only each option's icon; its label stays for screen readers. */
  iconOnly?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-2 text-tight font-bold"}>{label}</legend>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <label key={o.value} className="choice">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              disabled={o.disabled}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.icon}
            {iconOnly ? <span className="sr-only">{o.label}</span> : <span>{o.label}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
