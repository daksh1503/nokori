import type { Job } from "@/lib/api";

/**
 * The colours a job can get. Each stays clear of the action blue and of the
 * status colours of both themes, and they differ in lightness as well as in hue, so
 * that colour-blind students can tell them apart. The distances are checked in
 * tests/unit/job-colors.test.ts. The API stores them in capitals.
 */
export const JOB_COLORS = [
  { value: "#F03A8C", name: "pink" },
  { value: "#1795B8", name: "sea" },
  { value: "#45CF4A", name: "green" },
  { value: "#8A4CF0", name: "violet" },
  { value: "#84700F", name: "olive" },
  { value: "#7EEEEE", name: "ice" },
  { value: "#64156A", name: "plum" },
  { value: "#C8B0F8", name: "lilac" },
] as const;

export const isOffered = (color: string): boolean =>
  JOB_COLORS.some((c) => c.value === color.toUpperCase());

/** The first colour no other job has. */
export function nextColor(jobs: Pick<Job, "color">[] = []): string {
  const used = new Set(jobs.map((j) => j.color.toUpperCase()));
  const free = JOB_COLORS.find((c) => !used.has(c.value));
  return (free ?? JOB_COLORS[jobs.length % JOB_COLORS.length]!).value;
}
