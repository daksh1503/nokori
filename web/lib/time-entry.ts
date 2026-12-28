import { addMinutesToTime, isValidTime } from "./dates";

/** A complete 24-hour time while someone is still typing: "17:00" or "1700". Else "". */
export function readTime(text: string): string {
  const t = text.trim();
  const time = /^\d{4}$/.test(t) ? `${t.slice(0, 2)}:${t.slice(2)}` : t;
  return isValidTime(time) ? time : "";
}

/** What someone meant when they left the field: "9" is 09:00, "930" is 09:30, "17.30" is 17:30. */
export function finishTime(text: string): string {
  const m = /^(\d{1,2})(?:[:.\s]?(\d{2}))?$/.exec(text.trim());
  if (!m) return "";
  const time = `${m[1]!.padStart(2, "0")}:${m[2] ?? "00"}`;
  return isValidTime(time) ? time : "";
}

/** The next half hour before or after a time; an empty time starts at `start`. */
export function stepTime(time: string, by: 1 | -1, start = "17:00"): string {
  if (!isValidTime(time)) return start;
  const past = Number(time.slice(3)) % 30;
  if (past === 0) return addMinutesToTime(time, by * 30);
  return addMinutesToTime(time, by === 1 ? 30 - past : -past);
}
