import { describe, expect, it } from "vitest";

import vercel from "../../vercel.json";

const globalHeaders = Object.fromEntries(
  vercel.headers
    .filter((rule) => rule.source === "/(.*)")
    .flatMap((rule) => rule.headers.map(({ key, value }) => [key.toLowerCase(), value])),
);

function directives(csp: string): Record<string, string[]> {
  return Object.fromEntries(
    csp
      .split(";")
      .map((d) => d.trim().split(/\s+/))
      .filter((parts) => parts[0])
      .map(([name, ...values]) => [name, values]),
  );
}

describe("vercel.json security headers", () => {
  const csp = directives(globalHeaders["content-security-policy"] ?? "");

  it.each([
    ["strict-transport-security", /max-age=\d{8,}/],
    ["x-content-type-options", /^nosniff$/],
    ["x-frame-options", /^DENY$/],
    ["referrer-policy", /^strict-origin-when-cross-origin$/],
    ["permissions-policy", /camera=\(\)/],
  ])("sets %s", (name, pattern) => {
    expect(globalHeaders[name]).toMatch(pattern);
  });

  it.each([
    ["default-src", ["'self'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ])("CSP %s is %j", (name, want) => {
    expect(csp[name]).toEqual(want);
  });

  it("never allows eval or wildcard sources", () => {
    for (const [name, values] of Object.entries(csp)) {
      expect(values, name).not.toContain("'unsafe-eval'");
      expect(values, name).not.toContain("*");
      expect(values, name).not.toContain("https:");
      expect(values, name).not.toContain("http:");
    }
  });

  it("lets the WebAssembly of the demo run, only in scripts", () => {
    const allowing = Object.keys(csp).filter((name) => csp[name]!.includes("'wasm-unsafe-eval'"));
    expect(allowing).toEqual(["script-src"]);
    expect(csp["worker-src"]).toEqual(["'self'"]);
  });

  it("only allows Google Sign-In as a third-party origin", () => {
    const external = Object.entries(csp).flatMap(([name, values]) =>
      values.filter((v) => v.includes("://")).map((v) => `${name} ${v}`),
    );
    expect(external.sort()).toEqual([
      "connect-src https://accounts.google.com/gsi/",
      "frame-src https://accounts.google.com/gsi/",
      "script-src https://accounts.google.com/gsi/client",
      "style-src https://accounts.google.com/gsi/style",
    ]);
  });
});
