"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

import { JOB_COLORS } from "./job-colors";
import { JobLight } from "./job-light";

const NAMES = {
  "#0F766E": "teal",
  "#C2410C": "orange",
  "#1D4ED8": "blue",
  "#7E22CE": "purple",
  "#BE185D": "pink",
  "#15803D": "green",
  "#B45309": "amber",
  "#475569": "slate",
} as const;

/** Each colour as the shift it will be, in a day of sky. */
export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const t = useTranslations("Settings");
  const current = value.toUpperCase();
  // A colour set before this list existed stays available.
  const colors = JOB_COLORS.includes(current) ? JOB_COLORS : [...JOB_COLORS, current];
  const name = (c: string) => t(`colors.${NAMES[c as keyof typeof NAMES] ?? "own"}`);
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{t("jobColor")}</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {colors.map((c) => (
          <label key={c} className="group relative cursor-pointer">
            <input
              type="radio"
              name="job-color"
              value={c}
              checked={current === c}
              onChange={() => onChange(c)}
              className="peer sr-only"
            />
            <JobLight
              color={c}
              tone="page"
              className="h-20 ring-offset-2 ring-offset-card transition-transform duration-150 ease-(--ease-out) group-active:scale-95 peer-checked:ring-3 peer-checked:ring-foreground peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-accent"
            />
            <span className="mt-1.5 flex items-center justify-center gap-0.5 text-xs text-muted group-has-checked:font-bold group-has-checked:text-foreground">
              {current === c ? (
                <Check className="size-3" strokeWidth={3} aria-hidden="true" />
              ) : null}
              {name(c)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
