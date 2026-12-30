import type { DateString, Job, LimitMode, LimitSettings, VacationPeriod } from "@/lib/api";
import type { MonthPage, RoomBook } from "@/lib/pixel/room";
import type { RoomJob } from "@/lib/pixel/model";
import { letterOf } from "@/lib/facts";

import { firstOfMonth, monthOnWall, monthPage, type Days } from "./month-page";

/**
 * What somebody is trying out in an open box. The room shows it at once, on the
 * thing itself, and says that it is not saved. An entry of `id` null is new.
 */
export type Tried = {
  bufferMinutes?: number | null;
  mode?: LimitMode;
  timezone?: string;
  job?: Pick<Job, "name" | "color"> & { id: string | null };
  /** One day is there and the other is not typed yet: only that one is marked. */
  vacation?: { id: string | null; startDate: DateString; endDate: DateString };
  /** It only holds up what is saved: the uniform of the job that is open. */
  isSaved?: boolean;
};

type Saved = {
  jobs: readonly Job[] | undefined;
  vacations: readonly VacationPeriod[] | undefined;
  limits: LimitSettings | undefined;
  hasPermit: boolean;
  today: DateString;
};

/** What the things in the room show. */
export type RoomFacts = {
  /** Every job on the rail; `held` is the one that is open in the box. */
  jobs: readonly (RoomJob & { held: boolean })[];
  permit: boolean;
  /** The wall calendar: its month, and the days of the vacations on it. */
  month: DateString;
  page: MonthPage;
  book: RoomBook;
  /** Null while it is not known. */
  bufferMinutes: number | null;
};

function jobsOnRail(saved: Saved["jobs"], tried: Tried["job"]): RoomFacts["jobs"] {
  const hang = (job: Pick<Job, "name" | "color">, held: boolean) => ({
    color: job.color,
    letter: letterOf(job.name),
    held,
  });
  const all = saved ?? [];
  const jobs = all
    // an archived job hangs there only while it is in the hand
    .filter((j) => !j.archived || j.id === tried?.id)
    .map((j) => (j.id === tried?.id ? hang(tried, true) : hang(j, false)));
  return tried?.id === null ? [...jobs, hang(tried, true)] : jobs;
}

function vacationsOnWall(saved: Saved["vacations"], tried: Tried["vacation"]): readonly Days[] {
  if (!tried) return saved ?? [];
  const others = (saved ?? []).filter((v) => v.id !== tried.id);
  const startDate = tried.startDate || tried.endDate;
  const endDate = tried.endDate || startDate;
  return startDate && startDate <= endDate ? [...others, { startDate, endDate }] : others;
}

/** No day is on the sheet while nobody knows which of them are vacation. */
const EMPTY_PAGE: MonthPage = { lead: 0, marked: [] };

const BOOKS: Record<LimitMode, RoomBook> = { safe: "plain", standard: "risky" };

/** What is saved, with what is being tried put over it. */
export function roomFacts(saved: Saved, tried: Tried | null): RoomFacts {
  const vacations = vacationsOnWall(saved.vacations, tried?.vacation);
  const asked = tried?.vacation?.startDate || tried?.vacation?.endDate;
  const mode = tried?.mode ?? saved.limits?.mode;
  // While dates are typed, the wall shows their month, also when it is long over.
  const month = asked ? firstOfMonth(asked) : monthOnWall(saved.today, vacations);
  return {
    jobs: jobsOnRail(saved.jobs, tried?.job),
    permit: saved.hasPermit,
    month,
    page: saved.vacations || asked ? monthPage(month, vacations) : EMPTY_PAGE,
    book: mode ? BOOKS[mode] : "blank",
    bufferMinutes:
      tried?.bufferMinutes !== undefined
        ? tried.bufferMinutes
        : (saved.limits?.safetyBufferMinutes ?? null),
  };
}
