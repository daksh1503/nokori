"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useToday } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { ErrorState, Loading } from "@/components/ui/states";
import type { VacationPeriod } from "@/lib/api";
import { daysBetween } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useQuery } from "@/lib/query";

import { Ghost, Section } from "./section";
import { VacationSheet } from "./vacation-editor";
import { whenIs } from "./year";
import { YearStrip } from "./year-strip";

export function VacationsSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  const today = useToday();
  const vacations = useQuery("vacations", (a) => a.listVacations());
  const [editing, setEditing] = useState<VacationPeriod | "new" | null>(null);
  const list = [...(vacations.data ?? [])].sort((a, b) => (a.startDate < b.startDate ? -1 : 1));

  return (
    <Section
      id="vacations"
      title={title}
      sub={t("vacationsBody")}
      action={
        <Button variant="secondary" onClick={() => setEditing("new")}>
          <Plus className="size-4" aria-hidden="true" />
          {t("addVacation")}
        </Button>
      }
    >
      {vacations.data ? (
        <div className={panel}>
          <YearStrip today={today} periods={list} />
          {list.length ? (
            <ul className={rows}>
              {list.map((v) => (
                <li key={v.id}>
                  <VacationRow vacation={v} onEdit={() => setEditing(v)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 max-w-[62ch] border-t border-rule pt-5 text-pretty text-muted">
              {t("noVacations")}
            </p>
          )}
        </div>
      ) : vacations.error ? (
        <ErrorState error={vacations.error} onRetry={vacations.refetch} />
      ) : (
        <Loading>
          <Ghost>
            <div className={panel}>
              <YearStrip today={today} periods={[]} />
              <ul className={rows}>
                <li>
                  <VacationRow
                    vacation={{ id: "", label: "–", startDate: today, endDate: today }}
                    onEdit={() => undefined}
                  />
                </li>
              </ul>
            </div>
          </Ghost>
        </Loading>
      )}
      <VacationSheet
        vacation={editing === "new" ? undefined : (editing ?? undefined)}
        open={editing !== null}
        onClose={() => setEditing(null)}
      />
    </Section>
  );
}

const panel = "rounded-3xl bg-card p-5 shadow-card sm:p-7";
const rows = "mt-6 divide-y divide-rule border-t border-rule sm:-mb-3";

function VacationRow({ vacation: v, onEdit }: { vacation: VacationPeriod; onEdit: () => void }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const when = whenIs(useToday(), v);
  return (
    <button
      type="button"
      onClick={onEdit}
      className="group -mx-3 flex min-h-16 w-[calc(100%+1.5rem)] items-center gap-4 rounded-xl px-3 py-3 text-left hover:bg-surface"
    >
      <span className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_8.5rem] sm:items-baseline sm:gap-6">
        <span className="block truncate text-lg font-bold">{v.label || t("vacationUnnamed")}</span>
        <span className="block text-muted tabular-nums">
          <span className="mr-3 inline-block">{f.range(v.startDate, v.endDate)}</span>
          <span className="inline-block text-sm">
            {t("vacationDays", { count: daysBetween(v.startDate, v.endDate) + 1 })}
          </span>
        </span>
        <span
          className={`text-sm font-semibold sm:text-right ${when.kind === "now" ? "text-accent-strong" : "text-muted"}`}
        >
          {when.kind === "future"
            ? t("vacationIn", { count: when.days })
            : t(when.kind === "now" ? "vacationNow" : "vacationPast")}
        </span>
      </span>
      <ChevronRight
        className="size-5 shrink-0 text-muted transition-transform duration-150 ease-(--ease-out) group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </button>
  );
}
