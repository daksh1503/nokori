"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { ErrorState, Loading } from "@/components/ui/states";

import { BranchField, JobField, NoJobs } from "./job-fields";
import type { ShiftForm } from "./use-shift-form";

/**
 * All that is missing after a "yes": the job, and its branch when it has
 * several. It takes the place of the day and the times, under the same answer.
 */
export function JobStep({
  form,
  isRisky,
  isReady,
  isAdding,
  onAdd,
  onBack,
  onLeave,
}: {
  form: ShiftForm;
  isRisky: boolean;
  /** The answer stands; while it is asked again nothing can be added. */
  isReady: boolean;
  isAdding: boolean;
  onAdd: () => void;
  /** Back to the day and the times. */
  onBack: () => void;
  /** Off to another screen. */
  onLeave: () => void;
}) {
  const t = useTranslations("Check");
  const { values, jobs, branches, change } = form;
  const canChoose = !form.isLoading && !form.error && jobs.length > 0;
  return (
    <div className="flex min-h-0 flex-col gap-3">
      {/* the margin leaves room for the focus ring at the edges */}
      <fieldset
        disabled={isAdding}
        className="-mx-2 flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-2 pb-2 *:shrink-0"
      >
        {canChoose ? (
          <>
            <JobField
              jobs={jobs}
              value={values.jobId}
              onChange={(jobId) => change({ jobId })}
              hideLabel
            />
            <BranchField
              branches={branches}
              value={values.branchId}
              onRetry={form.retryBranches}
              onChange={(branchId) => change({ branchId })}
            />
          </>
        ) : form.isLoading ? (
          <Loading />
        ) : form.error ? (
          <ErrorState error={form.error} onRetry={form.retry} />
        ) : (
          <NoJobs onLeave={onLeave} />
        )}
      </fieldset>
      <div className="flex shrink-0 flex-wrap items-stretch gap-1">
        <Button variant="secondary" className="flex-auto" disabled={isAdding} onClick={onBack}>
          {t("changeTimes")}
        </Button>
        {canChoose ? (
          <Button
            variant={isRisky ? "secondary" : "primary"}
            className="min-w-36 flex-1 basis-44"
            disabled={!isReady}
            busy={isAdding ? t("adding") : undefined}
            onClick={onAdd}
          >
            {t(isRisky ? "addRisky" : "addThis")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
