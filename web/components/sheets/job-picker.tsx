"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

import { Link } from "@/i18n/navigation";
import type { Job } from "@/lib/api";

/** Which job a shift is for: one tap, in the job's own colour. */
export function JobPicker({
  jobs,
  value,
  error,
  onChange,
}: {
  jobs: Job[];
  value: string;
  error?: string;
  onChange: (id: string) => void;
}) {
  const t = useTranslations("Shift");
  return (
    <fieldset className="min-w-0" aria-describedby={error ? "shift-job-error" : undefined}>
      <legend className="mb-2 text-sm font-medium">{t("job")}</legend>
      {jobs.length ? (
        <div className="flex flex-wrap gap-2">
          {jobs.map((j) => {
            const on = j.id === value;
            return (
              <label
                key={j.id}
                className={`relative flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-transform duration-150 ease-(--ease-out) active:scale-[0.97] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${on ? "border-transparent text-white" : "border-field bg-card hover:bg-surface"}`}
                style={on ? { background: j.color } : undefined}
              >
                <input
                  type="radio"
                  name="shift-job"
                  value={j.id}
                  checked={on}
                  onChange={() => onChange(j.id)}
                  className="sr-only"
                />
                {on ? (
                  <Check className="size-4 shrink-0" strokeWidth={3} aria-hidden="true" />
                ) : (
                  <span
                    className="mx-0.5 size-3 shrink-0 rounded-full"
                    style={{ background: j.color }}
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">
                  {j.archived ? t("jobArchived", { name: j.name }) : j.name}
                </span>
              </label>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted">
          {t.rich("noJobs", {
            link: (words) => (
              <Link
                href="/settings#jobs"
                className="inline-flex min-h-11 items-center font-semibold text-accent-strong underline underline-offset-4"
              >
                {words}
              </Link>
            ),
          })}
        </p>
      )}
      {error && jobs.length ? (
        <p id="shift-job-error" role="alert" className="mt-1.5 text-sm font-medium text-over">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
