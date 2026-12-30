"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { ColorField } from "@/components/settings/color-field";
import { JOB_COLORS } from "@/components/settings/job-colors";
import { Button } from "@/components/ui/button";

/** The colour the job gets, in one row. All the others come when they are asked for. */
export function ColorRow({
  value,
  error,
  onChange,
}: {
  value: string;
  error?: string;
  onChange: (color: string) => void;
}) {
  const t = useTranslations("Settings");
  const to = useTranslations("Onboarding");
  const [isOpen, setOpen] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isOpen) field.current?.querySelector<HTMLElement>("input:checked")?.focus();
  }, [isOpen]);
  if (isOpen || error) {
    return (
      <div ref={field}>
        <ColorField value={value} error={error} onChange={onChange} />
      </div>
    );
  }
  const name = JOB_COLORS.find((c) => c.value === value)?.name;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <p className="flex min-w-0 flex-1 items-center gap-2">
        <span className="text-tight font-bold">{t("jobColor")}</span>
        <span className="job-dot size-6!" style={{ background: value }} aria-hidden="true" />
        {name ? t(`color.${name}`) : null}
      </p>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {to("otherColor")}
      </Button>
    </div>
  );
}
