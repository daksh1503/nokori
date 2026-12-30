"use client";

import { useId, type ReactNode } from "react";

/** Wide keys below each other, for answers that need a line of explanation. */
export function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: { value: T; label: ReactNode; hint: ReactNode }[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <label key={o.value} className="choice justify-start! text-start!">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="sr-only"
          />
          <span className="min-w-0 py-0.5">
            <span className="block">{o.label}</span>
            <span className="block text-tight font-normal">{o.hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
