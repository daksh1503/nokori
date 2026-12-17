import { describe, expect, it } from "vitest";

import messages from "@/messages/en.json";

type Tree = { [key: string]: string | Tree };

function leaves(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([k, v]) =>
    typeof v === "string"
      ? [[`${prefix}${k}`, v] as [string, string]]
      : leaves(v, `${prefix}${k}.`),
  );
}

describe("messages/en.json", () => {
  it("has no empty strings", () => {
    const empty = leaves(messages as Tree).filter(([, v]) => v.trim() === "");
    expect(empty).toEqual([]);
  });

  it("contains the exact disclaimer required by the spec", () => {
    expect(messages.Common.disclaimer).toBe(
      "Nokori is a helper, not legal advice. Confirm the rules and your vacation dates with your university.",
    );
  });
});
