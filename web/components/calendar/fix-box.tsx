"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { JobName } from "@/components/job-name";
import { useSheets } from "@/components/sheets";
import { StatusWord } from "@/components/status-word";
import { Sprite } from "@/components/town/sprite";
import { TownText } from "@/components/town/town-text";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/states";
import { useQuery } from "@/lib/query";
import type { CalendarDay, DateString, FixOption, Job, OverStretch, Shift } from "@/lib/api";
import { byDate, isWorked, nextWithTime } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { sparrowSprites } from "@/lib/pixel/sprites";
import type { Freshness } from "@/lib/use-slow-refresh";
import { useWords } from "@/lib/words";

import { holds, touches, type Days } from "./days";
import { useCanFix } from "./overview-box";
import { focusOn } from "./scrolling";
import { ShiftSlip, useJobAndBranch, useShiftTimes } from "./shift-slip";

const sparrow = () => sparrowSprites()[0]!;

type Choice = FixOption & { shift: Shift };

/** The stretch as it is now, its coming shifts, and what removing each one would do. */
export function useFix(fix: FixState | null, stretch: OverStretch | undefined, shifts: Shift[]) {
  const key = stretch ? `calendar:fix:${stretch.from}:${stretch.to}` : null;
  const query = useQuery(key, (api) => api.fixOptions(stretch!.from, stretch!.to));
  // An answer from before a change would still offer what the change has settled.
  const options = query.refreshing ? undefined : query.data;
  const choices = stretch
    ? options?.flatMap((o): Choice[] => {
        const shift = shifts.find((s) => s.id === o.shiftId);
        return shift ? [{ ...o, shift }] : [];
      })
    : undefined;
  return { choices, error: query.error, retry: query.refetch };
}

export type FixState = {
  /** The days that are being fixed; they stay when their dates change. */
  days: Days;
  /** Shifts removed so far. */
  removed: Shift[];
  /** The day whose box Fix was opened from. */
  cameFrom: DateString | null;
};

/**
 * Fixing a stretch over a limit. The student chooses a shift, says yes once
 * more, and can undo it. Nokori picks none.
 */
export function FixBox({
  fix,
  stretch,
  over,
  answer,
  hours,
  freshness,
  shifts,
  jobs,
  days,
  today,
  now,
  onGoOn,
  onClose,
  children,
}: {
  fix: FixState;
  stretch: OverStretch | undefined;
  /** Every stretch over a limit: others may share days with the one that is fixed. */
  over: OverStretch[];
  answer: ReturnType<typeof useFix>;
  /** The answer that `stretch` comes from: another object when it was asked again. */
  hours: object;
  freshness: Freshness;
  shifts: Shift[];
  jobs: Job[];
  days: CalendarDay[];
  today: DateString;
  now: Date;
  onGoOn: (next: OverStretch) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ shift: Shift; hours: object } | null>(null);
  const jobOf = (s: Shift) => jobs.find((j) => j.id === s.jobId);
  // Until the hours are counted without it, the old problem would ask for a second shift.
  if (removing?.hours === hours && freshness !== "old")
    return <Removing shift={removing.shift} job={jobOf(removing.shift)} />;
  // Without the hours nobody knows whether it is fixed already.
  if (freshness !== "known") return <NotKnown freshness={freshness} onClose={onClose} />;
  if (!stretch) {
    const next = over.filter((s) => touches(s, fix.days)).sort(byDate)[0];
    return <Fixed {...{ fix, next, jobs, onGoOn, onClose }} />;
  }
  const choice = answer.choices?.find((c) => c.shift.id === picked);
  if (!choice) {
    const someWorked = shifts.some((s) => holds(stretch, s.date) && isWorked(s, now));
    const list = { stretch, answer, jobs, days, today, someWorked, onClose };
    return (
      <>
        <FixList {...list} onPick={setPicked} />
        {children}
      </>
    );
  }
  return (
    <RemoveQuestion
      choice={choice}
      stretch={stretch}
      job={jobOf(choice.shift)}
      onRemove={() => {
        setRemoving({ shift: choice.shift, hours });
        setPicked(null);
      }}
      onDone={() => setPicked(null)}
    />
  );
}

/** The heading of a step takes the focus, so that a screen reader reads on from there. */
function useStepHeading() {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => focusOn(heading.current), []);
  return heading;
}

function NotKnown({ freshness, onClose }: { freshness: Freshness; onClose: () => void }) {
  const t = useTranslations("Fix");
  const te = useTranslations("Errors");
  const tf = useTranslations("Facts");
  const heading = useStepHeading();
  return (
    <>
      <h2 ref={heading} tabIndex={-1} className="font-bold outline-none">
        {freshness === "counting" ? tf("counting") : te("stale")}
      </h2>
      <Button variant="secondary" className="self-start" onClick={onClose}>
        {t("notNow")}
      </Button>
    </>
  );
}

function FixList({
  stretch,
  answer: { choices, error, retry },
  jobs,
  days,
  today,
  someWorked,
  onPick,
  onClose,
}: {
  stretch: OverStretch;
  answer: ReturnType<typeof useFix>;
  jobs: Job[];
  days: CalendarDay[];
  today: DateString;
  someWorked: boolean;
  onPick: (shiftId: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("Fix");
  const tk = useTranslations("Calendar");
  const words = useWords();
  const heading = useStepHeading();
  const jobOf = (s: Shift) => jobs.find((j) => j.id === s.jobId);
  return (
    <>
      <h2
        ref={heading}
        tabIndex={-1}
        className="flex flex-wrap items-baseline gap-x-3 gap-y-1 outline-none"
      >
        <TownText className="text-status-over">{words.over(stretch)}</TownText>
        <span className="font-bold">{words.overDates(stretch)}</span>
      </h2>
      {error ? (
        <ErrorState error={error} onRetry={retry} />
      ) : !choices ? (
        <p role="status">{t("loading")}</p>
      ) : choices.length ? (
        <>
          <p>
            {someWorked ? `${t("someWorked")} ` : null}
            {t(choices.some((c) => c.clears) ? "one" : "several")}
          </p>
          <ul className="flex flex-col gap-1">
            {choices.map((c) => (
              <li key={c.shiftId}>
                <FixChoice choice={c} job={jobOf(c.shift)} onPick={() => onPick(c.shiftId)} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>
          {someWorked ? tk("worked") : t("nothing")} {words.again(nextWithTime(days, today))}
        </p>
      )}
      <Button variant="secondary" className="self-start" onClick={onClose}>
        {t("notNow")}
      </Button>
    </>
  );
}

/** What would still be over without a shift, in words, and how many more; null when nothing would. */
function useStillOver() {
  const words = useWords();
  return (c: Choice) => {
    const s = c.stillOver[0];
    if (!s) return null;
    return { over: words.over(s), range: words.overDates(s), more: c.stillOver.length - 1 };
  };
}

function FixChoice({
  choice,
  job,
  onPick,
}: {
  choice: Choice;
  job: Job | undefined;
  onPick: () => void;
}) {
  const t = useTranslations("Fix");
  const tc = useTranslations("Common");
  const f = useFormat();
  const times = useShiftTimes();
  const still = useStillOver()(choice);
  const { shift } = choice;
  return (
    <ShiftSlip
      shift={shift}
      job={job}
      when={tc("join", { a: f.date(shift.date, "weekday"), b: times(shift) })}
      onClick={onPick}
    >
      <StatusWord status={still ? "over" : "ok"} className="text-tight">
        {still ? t("still", still) : t("clears")}
      </StatusWord>
    </ShiftSlip>
  );
}

function RemoveQuestion({
  choice,
  stretch,
  job,
  onRemove,
  onDone,
}: {
  choice: Choice;
  stretch: OverStretch;
  job: Job | undefined;
  onRemove: () => void;
  onDone: () => void;
}) {
  const t = useTranslations("Fix");
  const sheets = useSheets();
  const words = useWords();
  const still = useStillOver()(choice);
  const { shift } = choice;
  // Escape is the safe answer here; it does not leave Fix as well.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    onDone();
  };
  return (
    <div onKeyDown={onKeyDown}>
      <Confirm
        title={t("confirm")}
        yes={t("remove")}
        no={t("keep")}
        onNo={onDone}
        onYes={() => {
          onRemove();
          void sheets.removeShift(shift);
        }}
      >
        <ShiftFacts shift={shift} job={job} />
        <p>{still ? t("thenStill", still) : t("thenClear", { range: words.overDates(stretch) })}</p>
        <p className="text-tight text-soft">{t("yourPart")}</p>
        <Button
          variant="ghost"
          className="self-start"
          onClick={() => {
            onDone();
            sheets.openShift({ shift });
          }}
        >
          {t("change")}
        </Button>
      </Confirm>
    </div>
  );
}

/** From the last yes until the hours are here that were counted without the shift. */
function Removing({ shift, job }: { shift: Shift; job: Job | undefined }) {
  const t = useTranslations("Fix");
  const heading = useStepHeading();
  return (
    <>
      <h2 ref={heading} tabIndex={-1} className="flex items-center gap-2 font-bold outline-none">
        <Sprite pic={sparrow} lit className="animate-hop" />
        {t("removing")}
      </h2>
      <ShiftFacts shift={shift} job={job} />
    </>
  );
}

function ShiftFacts({ shift, job }: { shift: Shift; job: Job | undefined }) {
  const f = useFormat();
  const times = useShiftTimes();
  const name = useJobAndBranch(shift, job);
  return (
    <p className="flex flex-wrap items-baseline gap-x-3">
      <JobName color={job?.color ?? ""} name={name} className="font-bold" />
      <span className="font-bold">{f.date(shift.date, "weekday")}</span>
      <span>{times(shift)}</span>
    </p>
  );
}

/**
 * The stretch is gone. Nokori tells nobody, so it says who still has to know.
 * `next`: some of these days are still over, for another reason. Then nothing is "under the limit".
 */
function Fixed({
  fix,
  next,
  jobs,
  onGoOn,
  onClose,
}: {
  fix: FixState;
  next: OverStretch | undefined;
  jobs: Job[];
  onGoOn: (next: OverStretch) => void;
  onClose: () => void;
}) {
  const t = useTranslations("Fix");
  const tk = useTranslations("Calendar");
  const words = useWords();
  const canFix = useCanFix(next);
  const f = useFormat();
  const heading = useStepHeading();
  return (
    <>
      <h2 ref={heading} tabIndex={-1} className="outline-none">
        {next ? (
          <StatusWord status="over" className="text-lead">
            {t("stillOver", { over: words.over(next), range: words.overDates(next) })}
          </StatusWord>
        ) : (
          <StatusWord status="ok" className="text-lead">
            {t("done", { range: f.range(fix.days.from, fix.days.to) })}
          </StatusWord>
        )}
      </h2>
      {fix.removed.length ? (
        <>
          <p>{t("tell")}</p>
          <ul className="flex flex-col gap-1">
            {fix.removed.map((s) => (
              <li key={s.id}>
                <ShiftFacts shift={s} job={jobs.find((j) => j.id === s.jobId)} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {next && canFix ? (
          <Button
            variant="danger"
            aria-label={tk("fixRange", { range: words.overDates(next) })}
            onClick={() => onGoOn(next)}
          >
            {tk("fix")}
          </Button>
        ) : null}
        <Button variant={next ? "secondary" : "primary"} onClick={onClose}>
          {t("close")}
        </Button>
      </div>
    </>
  );
}
