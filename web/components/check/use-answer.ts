"use client";

import { useTranslations } from "next-intl";

import type { DateString, ShiftCheck, ShiftIssue, TimeString } from "@/lib/api";
import { useFormat } from "@/lib/format";

import {
  doubtOf,
  hasBegun,
  isLong,
  mainIssues,
  tightestLimit,
  verdictOf,
  type Counted,
  type Doubt,
  type Moment,
  type Question,
  type Verdict,
} from "./question";
import { useCheck, type CheckState } from "./use-check";
import { useHasPermit, useMode, useNow } from "./use-now";

/**
 * "ask": may the student say yes to it? Never yes to a time that has begun.
 * "save": the shift goes into the record, whatever the answer; one that has
 * begun gets facts instead of a yes or a no.
 */
export type Purpose = "ask" | "save";

export type AnswerKind =
  Verdict | Doubt | "unasked" | "checking" | "failed" | "long" | "past" | "record" | "permit";

export type Answer = {
  kind: AnswerKind;
  now: Moment;
  check?: ShiftCheck;
  /** An earlier end that the engine has said yes to. */
  shorterEnd?: TimeString;
  /** The first later day on which the same times are safe. */
  nextDay?: DateString;
  /** Everything there is to offer is known; until then a shorter shift is being checked. */
  complete: boolean;
  /** Still checking, for longer than it should take. */
  isSlow?: boolean;
  /** Counted in Standard mode, which the university has to confirm. */
  isStandard?: boolean;
  error?: unknown;
  retry?: () => void;
};

type Asked = {
  purpose: Purpose;
  question: Question;
  /** False until the student has touched the question or asked it. */
  isAsked?: boolean;
  /** The shift that is being changed: it does not count against itself. */
  excludeShiftId?: string;
};

type Facts = Asked & { now: Moment; hasPermit: boolean };

/** What stops the question before the engine is asked. */
function stopped({ purpose, question, isAsked, now, hasPermit }: Facts): AnswerKind | null {
  const doubt = doubtOf(question);
  if (purpose === "save") return doubt;
  if (!hasPermit) return "permit";
  if (isAsked === false) return "unasked";
  if (doubt) return doubt;
  if (hasBegun(question, now)) return "past";
  return isLong(question) ? "long" : null;
}

type Mode = ReturnType<typeof useMode>;

function kindOf(facts: Facts, asked: CheckState, { mode, error }: Mode): AnswerKind {
  const stop = stopped(facts);
  if (stop) return stop;
  if (asked.state === "failed") return "failed";
  if (asked.state !== "answered") return "checking";
  const verdict = verdictOf(asked.check);
  // A yes in Standard mode needs its warning, so it waits until the mode is known.
  if (verdict === "yes" && !mode) return error ? "failed" : "checking";
  if (facts.purpose === "ask" || verdict === "overlap") return verdict;
  if (hasBegun(facts.question, facts.now)) return "record";
  if (!facts.hasPermit) return "permit";
  return verdict === "yes" && isLong(facts.question) ? "long" : verdict;
}

const OFFERS: readonly AnswerKind[] = ["no", "risky", "overlap"];

/** The live answer to one shift. It changes with every change of the question. */
export function useAnswer(asked: Asked): Answer {
  const now = useNow();
  const hasPermit = useHasPermit();
  const limits = useMode();
  const facts = { ...asked, now, hasPermit };
  const { question, excludeShiftId } = asked;
  const state = useCheck(stopped(facts) ? null : { ...question, excludeShiftId }, now.date);
  const kind = kindOf(facts, state, limits);
  switch (state.state) {
    case "idle":
      return { kind, now, complete: true };
    case "asking":
      return { kind, now, complete: false, isSlow: state.isSlow };
    case "failed":
      return { kind, now, complete: true, error: state.error, retry: state.retry };
    case "answered": {
      const { check, shorter, complete } = state;
      if (kind === "failed")
        return { kind, now, complete: true, error: limits.error, retry: limits.retry };
      const isStandard = limits.mode === "standard";
      const answer = { kind, now, check, complete: true, isStandard };
      if (!OFFERS.includes(kind)) return answer;
      return {
        ...answer,
        complete,
        shorterEnd: shorter?.end,
        nextDay: check.nextSafeDate ?? undefined,
      };
    }
  }
}

export type AnswerWords = {
  word: string;
  ja?: string;
  lines: string[];
  /** The reason in a few words, for one line that stays in view. */
  short: string;
};

/** The answer in words: one word, the same in Japanese, and the reason with its dates. */
export function useAnswerWords(answer: Answer, question: Question): AnswerWords {
  const t = useTranslations("Check");
  const tf = useTranslations("Facts");
  const f = useFormat();
  const { kind, check, now, isStandard } = answer;

  const amounts = (c: Counted) => ({
    used: f.duration(c.usedMinutes),
    cap: f.duration(c.capMinutes),
    dates:
      c.rule === "vacation_daily_cap" && c.date
        ? f.date(c.date, "weekday")
        : f.range(c.windowStart ?? "", c.windowEnd ?? ""),
    limit: c.rule === "vacation_daily_cap" ? "day" : "days",
    classDays: c.rule === "standard_class_day_cap" ? "yes" : "no",
    tense: kind === "record" ? "past" : "coming",
  });

  /** What the days already have without this shift, when they were over before it. */
  const before = (i: ShiftIssue, c: ShiftCheck): string[] => {
    if (!i.preExisting) return [];
    const { start, binding } = c.busiestBefore;
    const isSame =
      binding.rule === i.rule && (i.date ? binding.date === i.date : start === i.windowStart);
    return [isSame ? t("already", { time: f.duration(binding.usedMinutes) }) : t("alreadyOver")];
  };

  const overLines = (c: ShiftCheck) => {
    const issues = mainIssues(c).filter((i) => i.status === "over");
    return [
      ...issues.map((i, n) => t(n ? "overToo" : "over", amounts(i))),
      ...(issues[0] ? before(issues[0], c) : []),
    ];
  };

  /** How much of the buffer is in use: with other shifts, not by this one alone. */
  const bufferLines = (c: ShiftCheck) => {
    const buffer = f.duration(c.safetyBufferMinutes);
    return [
      t("within", amounts(tightestLimit(c))),
      t(c.tightest.meter.remainingMinutes > 0 ? "buffer" : "bufferAll", { buffer }),
    ];
  };

  const longLine = isLong(question) ? [t("long")] : [];
  const standardLine = isStandard ? [t("standard")] : [];
  const plain = (word: string, line: string): AnswerWords => ({ word, lines: [line], short: line });
  const shortOf = (counted?: Counted) => (counted ? t("short", amounts(counted)) : "");

  switch (kind) {
    case "unasked":
      return plain(t("unaskedWord"), t("unasked"));
    case "checking": {
      const slow = answer.isSlow ? t("checkingSlow") : "";
      return { word: t("checking"), lines: slow ? [slow] : [], short: slow };
    }
    case "failed":
      return plain(t("failedWord"), t("failed"));
    case "unfinished":
      return plain(t("unfinishedWord"), t("unfinished"));
    case "badBreak":
    case "break":
      return plain(t("breakWord"), t(kind));
    case "same":
    case "long":
      return plain(t("doubtWord"), t(kind));
    case "past":
      return plain(t("pastWord"), t("past", { time: now.time, date: f.date(now.date, "weekday") }));
    case "permit":
      return { ...plain(t("permitWord"), t("permit")), ja: tf("noPermitJa") };
    case "record":
      return {
        word: t("recordWord"),
        lines: [t("record"), ...(check ? overLines(check) : []), ...longLine],
        short: t("record"),
      };
    case "yes": {
      const limit = check && tightestLimit(check);
      return {
        word: t("yes"),
        ja: t("yesJa"),
        lines: limit ? [t("over", amounts(limit)), ...standardLine] : [],
        short: shortOf(limit),
      };
    }
    case "no":
      return {
        word: t("no"),
        ja: t("noJa"),
        lines: [...(check ? overLines(check) : []), ...longLine],
        short: shortOf(check && mainIssues(check)[0]),
      };
    case "risky":
      return {
        word: t("risky"),
        ja: t("riskyJa"),
        lines: [...(check ? bufferLines(check) : []), t("late"), ...standardLine, ...longLine],
        short: shortOf(check && tightestLimit(check)),
      };
    case "overlap":
      return {
        word: t("no"),
        ja: t("overlapJa"),
        lines: [t("overlap")],
        short: t("overlapShort"),
      };
  }
}
