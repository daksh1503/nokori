import { test as base, expect, type Page, type Route } from "@playwright/test";

import { NOW, type AccountName } from "./accounts";
import { Recorder, recordingOf } from "./record";
import { Replay, type Asked } from "./replay";

const RECORD = process.env.RECORD;
/** Long enough for a question that is asked while something is being typed. */
const HEARD_MS = 900;

/** How the network behaves. Changes always go through; only questions are in trouble. */
type Network = "fine" | "failing" | "silent" | "offline";

/**
 * The API of one test: the recorded answers of the real one, under /api, or the
 * real one itself while recording.
 */
export class FakeApi {
  /** Everything the app has asked for or changed, in order. */
  readonly asked: Asked[] = [];
  /** Questions that are in no recording: the test fails, because nothing is made up. */
  readonly unknown: string[] = [];
  private network: Network = "fine";
  private held: (() => void)[] = [];

  constructor(private readonly source: Replay | Recorder) {}

  changes(method: string) {
    return this.asked.filter((a) => a.method === method && a.path !== "/api/check-shift");
  }

  /** "silent": no answer comes, until the network is "fine" again. */
  setNetwork(network: Network) {
    this.network = network;
    if (network === "fine") this.held.splice(0).forEach((go) => go());
  }

  endSession() {
    this.source.endSession();
  }

  /** While recording, time to hear also the answers between two key presses. */
  async heard(page: Page) {
    if (RECORD) await page.waitForTimeout(HEARD_MS);
  }

  readonly handle = async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const asked: Asked = {
      method: request.method(),
      path: url.pathname + url.search,
      body: (request.postDataJSON() as unknown) ?? undefined,
    };
    this.asked.push(asked);
    if (asked.method === "GET" || asked.path === "/api/check-shift") {
      if (this.network === "offline") return route.abort("internetdisconnected");
      if (this.network === "failing") return route.fulfill({ status: 500, body: "{}" });
      if (this.network === "silent") await new Promise<void>((go) => this.held.push(go));
    }
    const answer = await this.source.answer(asked);
    if (!answer) {
      this.unknown.push(`${asked.method} ${asked.path} ${JSON.stringify(asked.body ?? "")}`);
      return route.fulfill({ status: 501, body: "{}" });
    }
    const { status, body } = answer;
    await (status === 204 ? route.fulfill({ status }) : route.fulfill({ status, json: body }));
  };
}

/**
 * In place of the demo engine (public/demo/worker.js): asks under /api, where the
 * recorded answers are. demo.spec.ts is about the engine itself.
 */
const RECORDED_DEMO = `self.onmessage = async ({ data: { id, method, path, body } }) => {
  const headers = { "Content-Type": "application/json" };
  const answer = await fetch(path, { method, headers, body: body || undefined });
  self.postMessage({ id, status: answer.status, body: await answer.text() });
};`;

type Fixtures = {
  /** Which recorded account this test is about. */
  account: AccountName;
  /** Whether the visitor comes back to an open session. */
  signedIn: boolean;
  api: FakeApi;
};

export const test = base.extend<Fixtures>({
  account: ["demo", { option: true }],
  signedIn: [true, { option: true }],
  api: [
    async ({ page, account, signedIn }, use) => {
      const recorder = RECORD ? await Recorder.open(RECORD, account, signedIn) : null;
      const api = new FakeApi(recorder ?? new Replay(recordingOf(account), signedIn));
      await page.clock.setFixedTime(new Date(NOW));
      await page.route("**/api/**", (route) =>
        // the page may be closed while an answer is on its way
        api.handle(route).catch(() => undefined),
      );
      await page.route("**/demo/worker.js", (route) =>
        route.fulfill({ contentType: "text/javascript", body: RECORDED_DEMO }),
      );
      await use(api);
      await recorder?.save();
      expect(api.unknown, "questions without a recorded answer (see record.ts)").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
