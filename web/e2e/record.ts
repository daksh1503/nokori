import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { accountOf, TODAY, type AccountName } from "./accounts";
import { isQuestion, keyOf, type Answer, type Asked, type Moment, type Recording } from "./replay";

/*
 * Asks the real API instead of playing back, and writes down what it says.
 *
 *   RECORD=http://127.0.0.1:8091 npx playwright test --workers=1
 *
 * The clock of that API has to stand at NOW (accounts.ts). Answers are added to
 * the files in e2e/recorded; delete a file first to record an account anew.
 */
/** Playwright and Vitest are both started in web/. */
const FOLDER = join(process.cwd(), "e2e", "recorded");
const fileOf = (name: AccountName) => join(FOLDER, `${name}.json`);

export const recordingOf = (name: AccountName): Recording =>
  JSON.parse(readFileSync(fileOf(name), "utf8")) as Recording;

const dayFrom = (offset: number) =>
  new Date(Date.parse(`${TODAY}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;
const NAME = /\b(?:user|job|branch|vacation|shift)-[a-z0-9-]+/g;
type Thing = Record<string, unknown>;
type Named = { id: string };

/** Ids that say what they are, and are the same in every recording. */
class Names {
  private readonly toName = new Map<string, string>();
  private readonly toId = new Map<string, string>();

  /** Gives each new thing in an answer its name, and puts the names in. */
  stable(body: unknown): unknown {
    this.learn(body);
    return JSON.parse(JSON.stringify(body).replace(UUID, (id) => this.toName.get(id) ?? id));
  }

  real = (text: string) => text.replace(NAME, (name) => this.toId.get(name) ?? name);

  forget() {
    this.toName.clear();
    this.toId.clear();
  }

  private learn(value: unknown) {
    if (Array.isArray(value)) return value.forEach((v) => this.learn(v));
    if (!value || typeof value !== "object") return;
    const thing = value as Thing;
    if (typeof thing.id === "string" && !this.toName.has(thing.id)) {
      const wish = this.nameFor(thing);
      const name = this.toId.has(wish) ? `${wish}-${this.toId.size}` : wish;
      this.toName.set(thing.id, name);
      this.toId.set(name, thing.id);
    }
    Object.values(thing).forEach((v) => this.learn(v));
  }

  private nameFor(thing: Thing): string {
    const slug = (text: unknown) =>
      String(text)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-");
    if ("start" in thing) return `shift-${thing.date}-${String(thing.start).replace(":", "")}`;
    if ("startDate" in thing) return `vacation-${thing.startDate}`;
    if ("color" in thing) return `job-${slug(thing.name)}`;
    return "jobId" in thing ? `branch-${slug(thing.name)}` : "user-1";
  }
}

const emptyMoment = (): Moment => ({ answers: {}, changes: {} });

/** An account in the real API. Answers like Replay does, one question after the other. */
export class Recorder {
  private readonly names = new Names();
  private readonly recording: Recording;
  private now: Moment;
  private cookie = "";
  private signedIn: boolean;
  private last: Promise<unknown> = Promise.resolve();

  private constructor(
    private readonly base: string,
    private readonly name: AccountName,
    signedIn: boolean,
  ) {
    this.signedIn = signedIn;
    const nothing = { status: 0, body: null };
    this.recording = { signIn: nothing, refused: nothing, start: emptyMoment() };
    this.now = this.recording.start;
  }

  static async open(base: string, name: AccountName, signedIn: boolean): Promise<Recorder> {
    const recorder = new Recorder(base, name, signedIn);
    recorder.recording.refused = await recorder.ask({ method: "GET", path: "/api/me" });
    const signIn = await recorder.ask({ method: "POST", path: "/api/demo/session", body: {} });
    recorder.recording.signIn = signIn;
    await recorder.fill();
    await recorder.meetAll();
    return recorder;
  }

  endSession() {
    this.signedIn = false;
  }

  answer(asked: Asked): Promise<Answer> {
    const next = this.last.then(() => this.note(asked));
    this.last = next.catch(() => undefined);
    return next;
  }

  /** Adds what was heard to what is in the file already. */
  async save() {
    await this.last;
    mkdirSync(FOLDER, { recursive: true });
    let before: Recording | null = null;
    try {
      before = recordingOf(this.name);
    } catch {
      // the first recording of this account
    }
    const start = before ? merged(before.start, this.recording.start) : this.recording.start;
    writeFileSync(fileOf(this.name), linePerAnswer({ ...this.recording, start }));
  }

  private async note(asked: Asked): Promise<Answer> {
    if (asked.path === "/api/demo/session") {
      this.signedIn = true;
      return this.recording.signIn;
    }
    if (!this.signedIn) return this.recording.refused;
    if (asked.path === "/api/auth/logout") {
      this.signedIn = false;
      return { status: 204, body: null };
    }
    const answer = await this.ask(asked);
    const key = keyOf(asked);
    if (isQuestion(asked)) {
      if (answer.status !== 200) throw new Error(`${key}: ${answer.status}`);
      this.now.answers[key] = answer.body;
      return answer;
    }
    const then = answer.status < 400 ? emptyMoment() : undefined;
    this.now.changes[key] = { ...answer, then };
    if (then) this.now = then;
    return answer;
  }

  private async ask({ method, path, body }: Asked): Promise<Answer> {
    const response = await fetch(this.base + this.names.real(path), {
      method,
      headers: {
        cookie: this.cookie,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : this.names.real(JSON.stringify(body)),
    });
    const cookie = response.headers.getSetCookie()[0];
    if (cookie) this.cookie = cookie.split(";")[0]!;
    const text = await response.text();
    return {
      status: response.status,
      body: text ? this.names.stable(JSON.parse(text)) : null,
    };
  }

  /** Empties the new demo account and puts the shifts of this account in. */
  private async fill() {
    const account = accountOf(this.name);
    if (!account) return;
    const remove = (kind: string, id: string) =>
      this.done({ method: "DELETE", path: `/api/${kind}/${id}` });
    const add = (kind: string, body: unknown) =>
      this.done({ method: "POST", path: `/api/${kind}`, body });
    for (const kind of ["shifts", "jobs", "vacations"])
      for (const { id } of await this.list(kind)) await remove(kind, id);
    this.names.forget();
    const places: { jobId: string; branchId: string }[] = [];
    for (const { name, color, branch } of account.jobs) {
      const { job } = (await add("jobs", { name, color, hourlyWageYen: 1150 })) as { job: Named };
      const made = await add(`jobs/${job.id}/branches`, { name: branch });
      places.push({ jobId: job.id, branchId: (made as { branch: Named }).branch.id });
    }
    for (const [label, first, last] of account.vacations ?? [])
      await add("vacations", { label, startDate: dayFrom(first), endDate: dayFrom(last) });
    for (const [day, job, start, end, breakMinutes = 0] of account.shifts)
      await add("shifts", { ...places[job]!, date: dayFrom(day), start, end, breakMinutes });
    if (account.permit)
      await this.done({ method: "PATCH", path: "/api/me", body: { permitStatus: account.permit } });
  }

  /** Every id gets its name before the app asks: its own questions come in any order. */
  private async meetAll() {
    for (const job of await this.list("jobs"))
      await this.done({ method: "GET", path: `/api/jobs/${job.id}/branches` });
    await this.list("vacations");
    await this.list("shifts");
  }

  private async list(kind: string): Promise<Named[]> {
    const days = kind === "shifts" ? `?from=${dayFrom(-60)}&to=${dayFrom(60)}` : "";
    const answer = await this.done({ method: "GET", path: `/api/${kind}${days}` });
    return (answer as Record<string, Named[]>)[kind]!;
  }

  private async done(asked: Asked): Promise<unknown> {
    const { status, body } = await this.ask(asked);
    if (status >= 400) throw new Error(`${keyOf(asked)}: ${status} ${JSON.stringify(body)}`);
    return body;
  }
}

function merged(before: Moment, now: Moment): Moment {
  const changes = { ...before.changes };
  for (const [key, change] of Object.entries(now.changes)) {
    const old = changes[key]?.then;
    changes[key] = { ...change, then: old && change.then ? merged(old, change.then) : change.then };
  }
  return { answers: { ...before.answers, ...now.answers }, changes };
}

/** JSON with one answer on a line, in the order of the questions, so that a change is easy to see. */
function linePerAnswer({ signIn, refused, start }: Recording): string {
  const sorted = <T>(all: Record<string, T>) =>
    Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1));
  const moment = ({ answers, changes }: Moment): string =>
    `{"answers":{\n${sorted(answers)
      .map(([key, body]) => `${JSON.stringify(key)}:${JSON.stringify(body)}`)
      .join(",\n")}\n},"changes":{\n${sorted(changes)
      .map(([key, { status, body, then }]) => {
        const said = `"status":${status},"body":${JSON.stringify(body)}`;
        return `${JSON.stringify(key)}:{${said}${then ? `,"then":${moment(then)}` : ""}}`;
      })
      .join(",\n")}\n}}`;
  return `{"signIn":${JSON.stringify(signIn)},\n"refused":${JSON.stringify(refused)},\n"start":${moment(start)}}\n`;
}
