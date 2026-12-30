"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { fixBorder } from "@/components/calendar/shared";
import type { Job, Status } from "@/lib/api";
import { useFormat } from "@/lib/format";

/** What the colours, bands and shading mean. */
export function Legend({ jobs, fixing }: { jobs: Job[]; fixing?: Status }) {
  const t = useTranslations("Calendar");
  const f = useFormat();
  return (
    <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 px-1 text-sm text-muted">
      {jobs
        .filter((j) => !j.archived)
        .map((j) => (
          <Item
            key={j.id}
            mark={<span className="size-3 rounded-[4px]" style={{ background: j.color }} />}
          >
            {j.name}
          </Item>
        ))}
      <Item
        mark={<span className="text-xs font-semibold text-accent-strong">{f.duration(180)}</span>}
      >
        {t("legendLeft")}
      </Item>
      <Item mark={<span className="hatch size-4 rounded-[5px] bg-vacation" />}>
        {t("legendVacation")}
      </Item>
      <Item mark={<span className="h-0.5 w-6 rounded-full bg-band-ok" />}>{t("legendOk")}</Item>
      <Item
        mark={
          <span className="h-1.5 w-6 bg-[repeating-linear-gradient(90deg,var(--caution-mark)_0_6px,transparent_6px_9px)]" />
        }
      >
        {t("legendCaution")}
      </Item>
      <Item mark={<span className="h-1.5 w-6 rounded-full bg-over" />}>{t("legendOver")}</Item>
      {fixing ? (
        <Item mark={<span className={`size-4 rounded-[5px] border-[3px] ${fixBorder[fixing]}`} />}>
          {t("legendFixing")}
        </Item>
      ) : null}
    </ul>
  );
}

function Item({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true" className="grid place-items-center">
        {mark}
      </span>
      {children}
    </li>
  );
}
