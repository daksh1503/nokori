"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";

import type { Answer, AnswerKind, AnswerWords } from "@/components/check/use-answer";
import { endsNextDay, type Question } from "@/components/check/question";
import { JobName } from "@/components/job-name";
import { PixelIcon } from "@/components/pixel-icon";
import { Button } from "@/components/ui/button";
import type { Job, ShiftConflict } from "@/lib/api";
import { useFormat } from "@/lib/format";

/* The parts of an answer that both forms show: the reason, what to do next, and the rest. */

/** Colours for the word of an answer; the word itself says it. */
export const answerTone: Partial<Record<AnswerKind, string>> = {
  yes: "text-status-ok",
  no: "text-status-over",
  overlap: "text-status-over",
  risky: "text-status-caution",
};

/** "17:00–22:00", with "(next day)" when it ends then. */
export function useTimes() {
  const t = useTranslations("Common");
  return (q: Pick<Question, "start" | "end">) =>
    t(endsNextDay(q) ? "timeRangeNextDay" : "timeRange", { start: q.start, end: q.end });
}

/** The shifts in the way: job, day and times. */
export function OverlapList({ overlaps, jobs }: { overlaps: ShiftConflict[]; jobs?: Job[] }) {
  const t = useTranslations("Check");
  const f = useFormat();
  const times = useTimes();
  return (
    <ul className="flex flex-col gap-1">
      {overlaps.map((o) => {
        const job = jobs?.find((j) => j.id === o.jobId);
        return (
          <li key={o.id} className="flex flex-wrap items-center gap-x-2">
            {job ? <JobName color={job.color} name={job.name} className="font-bold" /> : null}
            <span>{t("overlapItem", { date: f.date(o.date, "weekday"), times: times(o) })}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Text in which a range of dates or times never breaks over two lines. */
function Together({ children }: { children: string }) {
  return children.split(/([^ ]*–[^ ]*)/).map((part, i) =>
    i % 2 ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

const VERDICTS: readonly AnswerKind[] = ["yes", "no", "risky", "overlap"];

/** "No." in front of its reason, so that no sentence can be read as the other answer. */
function Verdict({ kind, words }: { kind: AnswerKind; words: AnswerWords }) {
  if (!VERDICTS.includes(kind)) return null;
  return <b className={answerTone[kind]}>{`${words.word}. `}</b>;
}

/** The answer in one line, for the top of a low screen. */
export function AnswerLine({ kind, words }: { kind: AnswerKind; words: AnswerWords }) {
  return (
    <span className="block">
      <Verdict kind={kind} words={words} />
      {words.short ? <Together>{words.short}</Together> : kind === "checking" ? words.word : null}
    </span>
  );
}

/** Why: at most a few short sentences, and the shift that is in the way. */
export function AnswerReason({
  answer,
  words,
  jobs,
  hasWord = true,
}: {
  answer: Answer;
  words: AnswerWords;
  jobs?: Job[];
  /** Begin with the answer itself in bold. */
  hasWord?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <p>
        {hasWord ? <Verdict kind={answer.kind} words={words} /> : null}
        <Together>{words.lines.join(" ")}</Together>
      </p>
      {answer.kind === "overlap" && answer.check ? (
        <OverlapList overlaps={answer.check.overlaps} jobs={jobs} />
      ) : null}
    </div>
  );
}

/** Whether there is a next step to offer, or one is still being checked. */
export const hasOffers = (a: Answer): boolean =>
  !!a.nextDay || !!a.shorterEnd || (!a.complete && a.kind !== "checking");

/**
 * The next best thing after a "no" or a "risky", as keys for a row: tap to use
 * it. A shorter shift keeps its place while the engine is asked about it.
 */
export function Offers({
  answer,
  question,
  isMain = true,
  onChange,
}: {
  answer: Answer;
  question: Question;
  /** Something beside it can be the main key: then these step back. */
  isMain?: boolean;
  onChange: (patch: Partial<Question>) => void;
}) {
  const t = useTranslations("Check");
  const te = useTranslations("Errors");
  const f = useFormat();
  const times = useTimes();
  const { shorterEnd, nextDay, complete, retry } = answer;
  if (retry)
    return (
      <Button
        variant={isMain ? "primary" : "secondary"}
        className="min-w-36 flex-1"
        onClick={() => {
          onChange({}); // nothing new, but this key goes away too
          retry();
        }}
      >
        <PixelIcon name="retry" />
        {te("retry")}
      </Button>
    );
  if (!hasOffers(answer)) return null;
  const isPending = !complete;
  const main = isMain ? "primary" : "secondary";
  return (
    <>
      {isPending ? (
        <Button disabled className="min-w-36 flex-1 text-tight">
          {t("shorterPending")}
        </Button>
      ) : null}
      {shorterEnd ? (
        <Button
          variant={main}
          className="min-w-36 flex-1"
          onClick={() => onChange({ end: shorterEnd })}
        >
          <span>
            <Together>
              {t("shorter", { times: times({ start: question.start, end: shorterEnd }) })}
            </Together>
          </span>
        </Button>
      ) : null}
      {nextDay ? (
        <Button
          variant={shorterEnd || isPending ? "secondary" : main}
          className="min-w-36 flex-1"
          onClick={() => onChange({ date: nextDay })}
        >
          {t("nextDay", { date: f.date(nextDay, "weekday") })}
        </Button>
      ) : null}
    </>
  );
}

/** One step away: what the law allows, always called risky, and the busiest 7 days. */
export function AnswerDetails({ answer, question }: { answer: Answer; question: Question }) {
  const t = useTranslations("Check");
  const f = useFormat();
  const id = useId();
  const [open, setOpen] = useState(false);
  const { check, kind } = answer;
  const isAnswer = kind === "yes" || kind === "no" || kind === "risky";
  const facts = () => {
    if (!check) return [];
    const { legalMaxMinutes, maxSafeMinutes, busiestBefore: b, busiestAfter: a } = check;
    const safe =
      maxSafeMinutes > 0 ? t("safeMost", { time: f.dayDuration(maxSafeMinutes) }) : t("safeNone");
    const legal = t("legal", { start: question.start, time: f.dayDuration(legalMaxMinutes) });
    return [
      ...(legalMaxMinutes === 0
        ? [t("legalNone")]
        : legalMaxMinutes === maxSafeMinutes
          ? [safe] // the law allows no more than this, so there is nothing risky to name
          : [safe, legal]),
      t("busiest", {
        after: f.duration(a.totalMinutes),
        afterRange: f.range(a.start, a.end),
        before: f.duration(b.totalMinutes),
        beforeRange: f.range(b.start, b.end),
      }),
    ];
  };
  // Without a question that can be answered there is nothing to unfold.
  if (!isAnswer && kind !== "checking") return null;
  return (
    <div>
      <Button
        variant="ghost"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="text-link"
      >
        {t("more")}
        <PixelIcon name={open ? "up" : "down"} />
      </Button>
      <div id={id} hidden={!open} className="min-h-24">
        <ul className="flex flex-col gap-2">
          {isAnswer ? facts().map((line) => <li key={line}>{line}</li>) : <li>{t("checking")}</li>}
        </ul>
      </div>
    </div>
  );
}

const CALM_MS = 500;

const spoken = ({ word, lines }: AnswerWords) =>
  [/\w$/.test(word) ? `${word}.` : word, ...lines].filter(Boolean).join(" ");

/**
 * Says the answer to screen readers, with everything that is written about it,
 * and only once the student has stopped changing things.
 */
export function AnswerVoice({ words, isReady }: { words: AnswerWords; isReady: boolean }) {
  const [said, setSaid] = useState("");
  const text = isReady ? spoken(words) : "";
  useEffect(() => {
    const timer = setTimeout(() => setSaid(text), text ? CALM_MS : 0);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <p role="status" className="sr-only">
      {said}
    </p>
  );
}
