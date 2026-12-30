"use client";

import { useTranslations } from "next-intl";
import { useCallback, useId } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Sprite } from "@/components/town/sprite";
import { shopPic } from "@/lib/pixel/shop";
import { letterOf } from "@/lib/facts";

import { JOB_COLORS, isOffered } from "./job-colors";

/** How the job's shop will stand in the town, open and closed. */
export function ShopPreview({ color, name }: { color: string; name: string }) {
  const letter = letterOf(name);
  const open = useCallback(
    () => shopPic({ color, letter, open: true, size: "large" }),
    [color, letter],
  );
  const closed = useCallback(
    () => shopPic({ color, letter, open: false, size: "large" }),
    [color, letter],
  );
  return (
    <span className="flex items-end gap-2" aria-hidden="true">
      <Sprite pic={open} lit />
      <Sprite pic={closed} />
    </span>
  );
}

/**
 * The colour of a job, by name. A colour saved earlier that is no longer
 * offered stays in the list, so nobody has to give it up.
 */
export function ColorField({
  value,
  kept,
  error,
  onChange,
}: {
  value: string;
  /** The colour the job had when the form opened. */
  kept?: string;
  error?: string;
  onChange: (color: string) => void;
}) {
  const t = useTranslations("Settings");
  const name = useId();
  const options = JOB_COLORS.map((c) => ({
    value: c.value as string,
    label: t(`color.${c.name}`),
  }));
  if (kept && !isOffered(kept)) options.unshift({ value: kept, label: t("colorKept") });
  const isPicked = (color: string) => color.toUpperCase() === value.toUpperCase();
  const nonePicked = !options.some((o) => isPicked(o.value));
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-tight font-bold">{t("jobColor")}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-1">
        {options.map((o) => (
          <label key={o.value} className="choice justify-start! text-start!">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={isPicked(o.value)}
              // As in the browser: Tab stops at the picked one. Said here, because a sheet
              // would take the last one for its last stop and Tab would go no further.
              tabIndex={isPicked(o.value) || nonePicked ? undefined : -1}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            <span
              className="job-dot size-6! border-key-ink!"
              style={{ background: o.value }}
              aria-hidden="true"
            />
            <span className="min-w-0">{o.label}</span>
          </label>
        ))}
      </div>
      {error ? (
        <p role="alert" className="mt-2 flex gap-1.5 text-tight font-bold text-status-over">
          <PixelIcon name="alert" />
          <span>{error}</span>
        </p>
      ) : null}
    </fieldset>
  );
}
