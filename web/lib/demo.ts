import type { FetchLike } from "./api";

/*
 * "Try the demo" runs in the browser (SPEC §9.4): public/demo/worker.js is the
 * real API with made-up data in memory. From the start of a demo to its end every
 * request goes there and none to the server; at any other time it is the reverse.
 */

type Answer = { id: number; status: number; body: string } | { failed: true };
type Waiting = { resolve: (response: Response) => void; reject: (error: Error) => void };

/** One demo. Its data goes when it is closed, or with the page. */
class DemoApi {
  private readonly worker = new Worker("/demo/worker.js");
  private readonly waiting = new Map<number, Waiting>();
  private asked = 0;
  isClosed = false;

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ("failed" in data) return this.close();
      const { id, status, body } = data;
      this.waiting.get(id)?.resolve(new Response(status === 204 ? null : body, { status }));
      this.waiting.delete(id);
    };
    this.worker.onerror = () => this.close();
  }

  ask(method: string, path: string, body: string): Promise<Response> {
    return new Promise((resolve, reject) => {
      const id = ++this.asked;
      this.waiting.set(id, { resolve, reject });
      this.worker.postMessage({ id, now: Date.now(), method, path, body });
    });
  }

  /** Whoever still waits hears the same as when a connection is lost. */
  close() {
    this.isClosed = true;
    this.worker.terminate();
    for (const { reject } of this.waiting.values()) reject(new TypeError("the demo has stopped"));
    this.waiting.clear();
  }
}

/** A demo that nobody has asked for yet: downloaded and started, without any data. */
let prepared: DemoApi | null = null;

/** Gets the engine ready before the tap. Fails silently: the tap tries again. */
export function prepareDemo() {
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  if (connection?.saveData) return;
  if (!prepared || prepared.isClosed) prepared = new DemoApi();
}

function takePrepared(): DemoApi | null {
  const ready = prepared?.isClosed ? null : prepared;
  prepared = null;
  return ready;
}

/** Sends requests to the server, or to the demo while there is one. */
export function withDemo(server: FetchLike): FetchLike {
  let demo: DemoApi | null = null;
  const end = () => {
    demo?.close();
    demo = null;
  };

  return async (input, init) => {
    const { pathname, search } = new URL(String(input), window.location.href);
    if (pathname === "/api/demo/session") {
      end();
      demo = takePrepared() ?? new DemoApi();
    } else if (pathname === "/api/auth/google") {
      end();
      takePrepared()?.close();
    }
    if (!demo) return server(input, init);

    const mine = demo;
    const body = typeof init?.body === "string" ? init.body : "";
    try {
      const response = await mine.ask(init?.method ?? "GET", pathname + search, body);
      if (pathname === "/api/auth/logout" && demo === mine) end();
      return response;
    } catch (error) {
      // A demo that never started is none: the next request is for the server again.
      if (pathname === "/api/demo/session" && demo === mine) end();
      throw error;
    }
  };
}
