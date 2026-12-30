"use client";

import { useTranslations } from "next-intl";
import { Fragment, useCallback, type ReactNode } from "react";

import { Sprite } from "@/components/town/sprite";
import { slipClass } from "@/components/ui/panel";
import type { Job } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { uniformPic } from "@/lib/pixel/extra";
import type { Pic } from "@/lib/pixel/px";
import { railPic } from "@/lib/pixel/room";
import { useQuery } from "@/lib/query";
import { letterOf } from "@/lib/facts";

/** A rail along the wall with a place for each uniform; more of them need another rail. */
export function Rail({ children }: { children: ReactNode }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))] gap-y-3">{children}</ul>
  );
}

/** One place on the rail, and what hangs there. Decoration: the words stand under it. */
export function Hook({ pic }: { pic: () => Pic }) {
  return (
    <span className="relative flex justify-center overflow-hidden" aria-hidden="true">
      <span className="absolute inset-0">
        <Sprite pic={railPic} lit />
      </span>
      <Sprite pic={pic} lit className="relative mt-(--u)" />
    </span>
  );
}

/** The uniform of a job, with its name, its wage and its branches on a paper label. */
export function JobHook({ job, onOpen }: { job: Job; onOpen: () => void }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const branches = useQuery(`branches:${job.id}`, (api) => api.listBranches(job.id));
  const uniform = useCallback(
    () => uniformPic(job.color, letterOf(job.name)),
    [job.color, job.name],
  );
  return (
    <button
      type="button"
      data-row={job.id}
      className="flex w-full cursor-pointer touch-manipulation flex-col px-0.5 text-start"
      onClick={onOpen}
    >
      <Hook pic={uniform} />
      <span
        className={slipClass(
          "relative -mt-[calc(var(--u)*3)] flex-col items-start! gap-0! pb-2.5!",
        )}
      >
        <span className="font-bold wrap-anywhere">{job.name}</span>{" "}
        <span className="text-tight text-soft">
          {t("wageValue", { amount: f.yen(job.hourlyWageYen) })}
          {job.archived ? ` ${t("archived")}` : ""}
        </span>{" "}
        {branches.data?.map((b) => (
          <Fragment key={b.id}>
            <span className="text-tight wrap-anywhere">{b.name}</span>{" "}
          </Fragment>
        ))}
      </span>
    </button>
  );
}
