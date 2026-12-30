const readers = new Map<string, Intl.DateTimeFormat>();

/** The minute of the day in a time zone, 0 to 1439, for the clock on the wall. */
export function minuteIn(timeZone: string, now: Date): number {
  let reader = readers.get(timeZone);
  if (!reader) {
    reader = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" });
    readers.set(timeZone, reader);
  }
  const [hours, minutes] = reader.format(now).split(":").map(Number);
  return ((hours ?? 0) % 24) * 60 + (minutes ?? 0);
}
