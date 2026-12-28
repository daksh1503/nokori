import { describe, expect, it } from "vitest";

import { finishTime, readTime, stepTime } from "@/lib/time-entry";

describe("readTime: only a complete time counts while typing", () => {
  it.each([
    ["17:00", "17:00"],
    ["1730", "17:30"],
    ["17", ""],
    ["173", ""],
    ["24:00", ""],
    ["17:60", ""],
    ["", ""],
  ])("%j is %j", (text, want) => expect(readTime(text)).toBe(want));
});

describe("finishTime: what was meant, after leaving the field", () => {
  it.each([
    ["9", "09:00"],
    ["17", "17:00"],
    ["930", "09:30"],
    ["17.30", "17:30"],
    ["7:05", "07:05"],
    ["25", ""],
    ["5pm", ""],
    ["", ""],
  ])("%j is %j", (text, want) => expect(finishTime(text)).toBe(want));
});

describe("stepTime: to the next half hour", () => {
  it.each([
    ["17:00", 1, "17:30"],
    ["17:00", -1, "16:30"],
    ["17:10", 1, "17:30"],
    ["17:10", -1, "17:00"],
    ["23:30", 1, "00:00"],
    ["00:00", -1, "23:30"],
    ["", 1, "17:00"],
  ] as const)("%s by %i is %s", (time, by, want) => expect(stepTime(time, by)).toBe(want));
});
