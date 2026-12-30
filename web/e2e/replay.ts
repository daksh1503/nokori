/**
 * Answers of the real API, played back. Nothing in here is worked out: every
 * figure was said by the rules engine when `record.ts` asked it.
 *
 * An account is a tree of moments. A moment holds the answer to each question;
 * a change (a shift added, a buffer saved) leads to the next moment, with new
 * answers. The end-to-end tests and the unit tests use the same recordings.
 */
export type Moment = {
  /** By question: "GET /api/status". A check of a shift counts as one, with its body. */
  answers: Record<string, unknown>;
  /** By change: "DELETE /api/shifts/…". Without `then` it was refused: nothing changed. */
  changes: Record<string, { status: number; body: unknown; then?: Moment }>;
};

export type Recording = {
  /** The answer to "Try the demo", for this account. */
  signIn: { status: number; body: unknown };
  /** What anybody hears who is not signed in. */
  refused: { status: number; body: unknown };
  start: Moment;
};

export type Answer = { status: number; body: unknown };
export type Asked = { method: string; path: string; body?: unknown };

export const isQuestion = ({ method, path }: Asked) =>
  method === "GET" || path === "/api/check-shift";

export const keyOf = ({ method, path, body }: Asked) =>
  [method, path, body === undefined ? "" : JSON.stringify(body)].filter(Boolean).join(" ");

/** One visit: it begins at the start of the account and moves on with every change. */
export class Replay {
  private now: Moment;

  constructor(
    private readonly recording: Recording,
    private signedIn = true,
  ) {
    this.now = recording.start;
  }

  endSession() {
    this.signedIn = false;
  }

  /** Null for something nobody has asked the real API yet. */
  answer(asked: Asked): Answer | null {
    if (asked.path === "/api/demo/session") {
      this.signedIn = true;
      return this.recording.signIn;
    }
    if (!this.signedIn) return this.recording.refused;
    if (asked.path === "/api/auth/logout") {
      this.signedIn = false;
      return { status: 204, body: null };
    }
    const key = keyOf(asked);
    if (isQuestion(asked)) {
      const body = this.now.answers[key];
      return body === undefined ? null : { status: 200, body };
    }
    const change = this.now.changes[key];
    if (change?.then) this.now = change.then;
    return change ? { status: change.status, body: change.body } : null;
  }
}
