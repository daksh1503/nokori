import type { Job } from "@/lib/api";

/** Job colours: each passes 3:1 against white and the dark card for graphics. */
export const JOB_COLORS = [
  "#0F766E",
  "#C2410C",
  "#1D4ED8",
  "#7E22CE",
  "#BE185D",
  "#15803D",
  "#B45309",
  "#475569",
];

export function nextColor(jobs: Job[] = []): string {
  const used = new Set(jobs.map((j) => j.color.toUpperCase()));
  return JOB_COLORS.find((c) => !used.has(c)) ?? JOB_COLORS[jobs.length % JOB_COLORS.length]!;
}
