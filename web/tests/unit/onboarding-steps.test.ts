import { describe, expect, it } from "vitest";

import { buffersFor } from "@/components/onboarding/buffer-step";
import { stepOf } from "@/components/onboarding/use-step";

describe("the step in the address", () => {
  it.each([
    ["", 1],
    ["#1", 1],
    ["#4", 4],
    ["#0", 1],
    ["#5", 1],
    ["#22", 1],
    ["#jobs", 1],
  ])("%s is step %i", (hash, step) => expect(stepOf(hash)).toBe(step));
});

describe("the safety buffers offered", () => {
  it("are the usual ones", () => expect(buffersFor(30, 90)).toEqual([30, 60, 90, 120]));
  it("leave out what the API does not accept", () =>
    expect(buffersFor(60, 90)).toEqual([60, 90, 120]));
  it("keep a value of the student's own", () =>
    expect(buffersFor(30, 75)).toEqual([30, 60, 75, 90, 120]));
});
