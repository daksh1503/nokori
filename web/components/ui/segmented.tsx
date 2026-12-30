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
}: {
  label: ReactNode;
  value: T;
  options: { value: T; label: ReactNode; icon?: ReactNode; disabled?: boolean }[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
}) {
  const name = useId();
  const isPicked = options.some((o) => o.value === value);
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
              // One stop for Tab. A dialog looks for its last stop and would find an
              // unpicked one, where the focus then stays.
              tabIndex={isPicked && value !== o.value ? -1 : undefined}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.icon}
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
