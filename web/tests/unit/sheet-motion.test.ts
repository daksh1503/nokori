import { describe, expect, it } from "vitest";

import { hidesWindow } from "@/components/town/cover";
import { isFollowing } from "@/components/ui/in-place";
import { toastsTop } from "@/components/ui/toast-place";

describe("a sheet over the street", () => {
  const phone = { width: 390, height: 844 };
  it.each([
    [{ width: 390, height: 844 }, true],
    [{ width: 390, height: 760 }, true], // 90 % is 759.6
    [{ width: 390, height: 759 }, false],
    [{ width: 389, height: 844 }, false],
  ])("%o hides the window: %s", (sheet, hidden) => {
    expect(hidesWindow(sheet, phone)).toBe(hidden);
  });

  it.each([
    [1000, 1000, true],
    [1000, 1060, true],
    [1000, 1061, false],
    [-Infinity, 0, false],
  ])("closed at %i, the next at %i: it follows: %s", (ended, now, follows) => {
    expect(isFollowing(ended, now)).toBe(follows);
  });
});

describe("the place of messages", () => {
  it.each([
    [undefined, 72, 844, 0],
    [{ bottom: 540 }, 72, 844, 468],
    [{ bottom: 844 }, 72, 844, 772],
    [{ bottom: 845 }, 72, 844, 0], // the lower edge is outside the window
    [{ bottom: 72 }, 72, 844, 0],
    [{ bottom: 71 }, 72, 844, 0], // it would stick out at the top
  ])("low edge %o, %i high, in a window of %i: %i", (low, height, windowHeight, top) => {
    expect(toastsTop(low, height, windowHeight)).toBe(top);
  });
});
