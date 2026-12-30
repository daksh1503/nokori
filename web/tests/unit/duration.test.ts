import { expect, it } from "vitest";

import { splitMinutes } from "@/lib/duration";

it.each([
  [0, { h: 0, m: 0 }],
  [59, { h: 0, m: 59 }],
  [60, { h: 1, m: 0 }],
  [90, { h: 1, m: 30 }],
  [1681, { h: 28, m: 1 }],
  [-61, { h: 1, m: 1 }], // "1h 1m over": the word says which way
])("%i minutes are split for a label, without the sign", (minutes, want) =>
  expect(splitMinutes(minutes)).toEqual(want),
);
