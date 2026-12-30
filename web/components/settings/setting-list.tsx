"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { useToday, useUser } from "@/components/app-shell";
import { JobName } from "@/components/job-name";
import { Sprite } from "@/components/town/sprite";
import { TownText } from "@/components/town/town-text";
import { useThemeChoice } from "@/lib/use-theme-choice";
import { Slip, SlipButton } from "@/components/ui/panel";
import type { Job, LimitSettings, VacationPeriod } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useMovement } from "@/lib/movement";
import type { QueryResult } from "@/lib/query";

import { lockPic } from "./room-scene";
import type { Thing } from "./things";
import { zoneName, zoneOffset } from "./zone-search";

export type RoomData = {
  jobs: QueryResult<Job[]>;
  vacations: QueryResult<VacationPeriod[]>;
  limits: QueryResult<LimitSettings>;
};

type RowProps = { data: RoomData; onOpen: (thing: Thing) => void };

/** The same settings as in the room, in groups, each with what is set now. */
export function SettingList(props: RowProps) {
  const t = useTranslations("Settings");
  return (
    <>
      <Group title={t("groupWork")}>
        <JobsRow {...props} />
        <VacationsRow {...props} />
        <PermitRow {...props} />
      </Group>
      <Group title={t("groupLimits")}>
        <LimitRows {...props} />
      </Group>
      <Group title={t("groupApp")}>
        <AppRows {...props} />
      </Group>
      <Group title={t("groupYou")}>
        <YouRows {...props} />
      </Group>
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <TownText as="h2">{title}</TownText>
      <ul className="flex flex-col gap-1">{children}</ul>
    </div>
  );
}

function Row({
  thing,
  label,
  value,
  children,
  onOpen,
}: {
  thing: Thing;
  label: string;
  value?: ReactNode;
  children: ReactNode;
  onOpen: (thing: Thing) => void;
}) {
  return (
    <li>
      <SlipButton
        data-thing={thing}
        aria-haspopup="dialog"
        className="pb-4!"
        onClick={() => onOpen(thing)}
      >
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-bold">{label}</span>{" "}
          {value ? <span className="min-w-0 font-bold wrap-anywhere">{value}</span> : null}
        </span>{" "}
        <span className="block text-tight text-soft">{children}</span>
      </SlipButton>
    </li>
  );
}

/** The value of a row whose data is on the way or did not come. */
function useWaiting() {
  const tc = useTranslations("Common");
  const te = useTranslations("Errors");
  return (query: QueryResult<unknown>): string => (query.error ? te("loadFailed") : tc("loading"));
}

const MOST_NAMES = 2;

function JobsRow({ data, onOpen }: RowProps) {
  const t = useTranslations("Settings");
  const waiting = useWaiting();
  const jobs = data.jobs.data?.filter((j) => !j.archived);
  if (!jobs || jobs.length === 0) {
    return (
      <Row
        thing="jobs"
        label={t("jobsTitle")}
        value={jobs ? t("noneYet") : undefined}
        onOpen={onOpen}
      >
        {jobs ? t("noJobs") : waiting(data.jobs)}
      </Row>
    );
  }
  const named = jobs.length > MOST_NAMES + 1 ? jobs.slice(0, MOST_NAMES) : jobs;
  return (
    <Row
      thing="jobs"
      label={t("jobsTitle")}
      value={t("jobsCount", { count: jobs.length })}
      onOpen={onOpen}
    >
      <span className="flex flex-wrap gap-x-4 text-ink">
        {named.map((j) => (
          <JobName key={j.id} color={j.color} name={j.name} />
        ))}
        {named.length < jobs.length ? (
          <span>{t("jobsMore", { count: jobs.length - named.length })}</span>
        ) : null}
      </span>
    </Row>
  );
}

function VacationsRow({ data, onOpen }: RowProps) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const today = useToday();
  const waiting = useWaiting();
  const all = data.vacations.data;
  const coming = all
    ?.filter((v) => v.endDate >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const next = coming?.[0];
  const words = () => {
    if (!all || !coming) return waiting(data.vacations);
    if (!next) return all.length ? t("vacationsOver") : t("noVacationsRow");
    const name = next.label || t("vacationUnnamed");
    // "All other days are class days" is true only when there is no other vacation.
    if (all.length === 1) return t("vacationRow", { name });
    return coming.length === 1 ? name : t("vacationRowMore", { name, count: coming.length - 1 });
  };
  return (
    <Row
      thing="vacations"
      label={t("vacationsTitle")}
      value={next ? f.range(next.startDate, next.endDate) : coming ? t("noneYet") : undefined}
      onOpen={onOpen}
    >
      {words()}
    </Row>
  );
}

function PermitRow({ onOpen }: RowProps) {
  const t = useTranslations("Settings");
  const has = useUser().permitStatus === "comprehensive";
  return (
    <Row
      thing="permit"
      label={t("permitTitle")}
      value={
        <span className={has ? "" : "text-status-caution"}>{has ? t("yes") : t("notYet")}</span>
      }
      onOpen={onOpen}
    >
      {has ? t("permitRow") : t("noPermitRow")}
    </Row>
  );
}

function LimitRows({ data, onOpen }: RowProps) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const waiting = useWaiting();
  const limits = data.limits.data;
  if (!limits) {
    const wait = waiting(data.limits);
    return (
      <>
        <Row thing="limits" label={t("modeTitle")} onOpen={onOpen}>
          {wait}
        </Row>
        <Row thing="buffer" label={t("bufferTitle")} onOpen={onOpen}>
          {wait}
        </Row>
        <LawRow>{wait}</LawRow>
      </>
    );
  }
  const amounts = {
    class: f.duration(limits.classWindowCapMinutes),
    vacation: f.duration(limits.vacationWindowCapMinutes),
    day: f.duration(limits.vacationDailyCapMinutes),
  };
  const safe = limits.mode === "safe";
  return (
    <>
      <Row
        thing="limits"
        label={t("modeTitle")}
        value={safe ? t("modeSafe") : t("modeStandard")}
        onOpen={onOpen}
      >
        {safe ? t("modeSafeRow", amounts) : t("modeStandardRow", amounts)}
      </Row>
      <Row
        thing="buffer"
        label={t("bufferTitle")}
        value={f.duration(limits.safetyBufferMinutes)}
        onOpen={onOpen}
      >
        {t("bufferRow")}
      </Row>
      <LawRow value={t("lawValue", amounts)}>{t("lawRow", amounts)}</LawRow>
    </>
  );
}

/** The limits of the law: paper with a lock on it, not a key, because nobody can change them. */
function LawRow({ value, children }: { value?: string; children: ReactNode }) {
  const t = useTranslations("Settings");
  return (
    <li className="my-1">
      <Slip className="flex items-center gap-2 py-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-bold">
            <span>{t("lawTitle")}</span> {value ? <span>{value}</span> : null}
          </p>
          <p className="text-tight text-soft">{children}</p>
        </div>
        <Sprite pic={lockPic} lit />
      </Slip>
    </li>
  );
}

function AppRows({ onOpen }: RowProps) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const user = useUser();
  const [theme] = useThemeChoice();
  const { moving, reduced } = useMovement();
  return (
    <>
      <Row thing="light" label={t("lightTitle")} value={t(`theme.${theme}`)} onOpen={onOpen}>
        {t("lightRow")}
      </Row>
      <Row
        thing="movement"
        label={t("movementTitle")}
        value={moving ? t("on") : t("off")}
        onOpen={onOpen}
      >
        {reduced ? t("movementReduced") : t("movementRow")}
      </Row>
      <Row
        thing="timezone"
        label={t("timezoneTitle")}
        value={t("timezoneValue", {
          zone: zoneName(user.timezone),
          offset: zoneOffset(user.timezone, f.locale),
        })}
        onOpen={onOpen}
      >
        {t("timezoneRow")}
      </Row>
    </>
  );
}

function YouRows({ onOpen }: RowProps) {
  const t = useTranslations("Settings");
  const user = useUser();
  return (
    <>
      <Row thing="name" label={t("nameTitle")} value={user.displayName} onOpen={onOpen}>
        {t("nameRow")}
      </Row>
      <Row thing="leave" label={t("leaveTitle")} onOpen={onOpen}>
        {user.isDemo ? t("leaveDemoBody") : t("leaveBody")}
      </Row>
    </>
  );
}
