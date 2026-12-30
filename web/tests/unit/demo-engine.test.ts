// @vitest-environment node
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { runInThisContext } from "node:vm";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { ACCOUNTS, NOW, type AccountName } from "../../e2e/accounts";
import { Recorder, recordingOf } from "../../e2e/record";
import type { Asked, Moment } from "../../e2e/replay";
import { hashOf, recorded } from "../../scripts/demo-sources.mjs";

// The file that visitors download (public/demo), asked the same questions as the
// real API on Postgres was when e2e/recorded was made: every answer must be equal.

type Request = (now: number, method: string, path: string, body: string) => [number, string];
type GoRuntime = { importObject: WebAssembly.Imports; run(i: WebAssembly.Instance): Promise<void> };
const world = globalThis as unknown as {
  Go: new () => GoRuntime;
  nokoriReady: () => void;
  nokoriRequest: Request;
};

let engine: WebAssembly.Module;

beforeAll(async () => {
  runInThisContext(readFileSync("public/demo/wasm_exec.js", "utf8"));
  engine = await WebAssembly.compile(gunzipSync(readFileSync("public/demo/api.wasm.gz")));
});
afterAll(() => vi.unstubAllGlobals());

/** A new engine, without data, behind fetch: the recorder asks it like a server. */
async function newEngine() {
  const go = new world.Go();
  const ready = new Promise<void>((resolve) => (world.nokoriReady = resolve));
  void go.run(await WebAssembly.instantiate(engine, go.importObject));
  await ready;
  const request = world.nokoriRequest;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const { pathname, search } = new URL(url);
    const body = (init.body as string | undefined) ?? "";
    const [status, answer] = request(Date.parse(NOW), init.method!, pathname + search, body);
    return new Response(status === 204 ? null : answer, { status });
  });
}

const askedBy = (key: string): Asked => {
  const [, method, path, body] = /^(\S+) (\S+)(?: (.*))?$/.exec(key)!;
  return { method: method!, path: path!, body: body ? JSON.parse(body) : undefined };
};

/** Without the moment a row was saved: the recorded ones are of the day they were recorded on. */
const answerIn = (body: unknown): unknown =>
  JSON.parse(
    JSON.stringify(body, (key, value) =>
      key === "createdAt" || key === "updatedAt" ? undefined : value,
    ),
  );

/** Every moment of a recording, with the changes that lead to it. */
function moments(moment: Moment, before: string[] = []): [string[], Moment][] {
  return [
    [before, moment],
    ...Object.entries(moment.changes).flatMap(([key, { then }]) =>
      then ? moments(then, [...before, key]) : [],
    ),
  ];
}

describe("the demo in the browser", () => {
  it("was compiled from the Go code as it is now (if not: cd api && make demo)", () => {
    const { packages, hash } = recorded() as { packages: string[]; hash: string };
    expect(hashOf(packages)).toBe(hash);
  });

  it.each(Object.keys(ACCOUNTS) as AccountName[])(
    "answers like the real API: %s",
    async (name) => {
      const recording = recordingOf(name);
      let compared = 0;
      for (const [before, moment] of moments(recording.start)) {
        await newEngine();
        const api = await Recorder.open("http://demo", name, true);
        for (const key of before) await api.answer(askedBy(key));
        for (const [key, body] of Object.entries(moment.answers)) {
          const answer = await api.answer(askedBy(key));
          expect(answerIn(answer.body), [...before, key].join("\n")).toEqual(answerIn(body));
          compared++;
        }
        for (const [key, { status, body, then }] of Object.entries(moment.changes)) {
          if (then) continue; // asked on the way to the next moment
          const answer = await api.answer(askedBy(key));
          expect(answer.status, key).toBe(status);
          expect(answerIn(answer.body), key).toEqual(answerIn(body));
          compared++;
        }
      }
      expect(compared).toBeGreaterThan(0);
    },
    30_000,
  );
});
