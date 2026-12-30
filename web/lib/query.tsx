"use client";

/**
 * A small in-memory data cache for API reads, shared by every screen.
 *
 * Keys are strings like "shifts:2026-12-01:2026-12-31". Writes call
 * invalidate("shifts") so every matching read refetches, or update() for an
 * optimistic change. Nothing here touches browser storage: the cache lives
 * only as long as the page (SPEC §14).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { createApiClient, type ApiClient } from "./api";
import { withDemo } from "./demo";

type Entry = {
  data?: unknown;
  error?: unknown;
  loading: boolean;
  /** New for every load; a fetch that started earlier is ignored. */
  version: number;
  fetcher?: () => Promise<unknown>;
};

const isUnder = (key: string, prefix: string) => key === prefix || key.startsWith(`${prefix}:`);

export class QueryCache {
  private entries = new Map<string, Entry>();
  private listeners = new Set<() => void>();
  /** Counts on over clear(): an answer for the last session must not fit a question of the next. */
  private versions = 0;
  /** The changes on their way, each as the prefixes it touches. */
  private running = new Set<string[]>();
  /** How often the answers under a prefix were made old by a change. */
  private changes = new Map<string, number>();
  /** The last piece of work of each line; see inTurn(). */
  private lines = new Map<string, Promise<unknown>>();

  snapshot(key: string): Entry | undefined {
    return this.entries.get(key);
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private emit() {
    for (const fn of this.listeners) fn();
  }

  private put(key: string, patch: Partial<Entry>) {
    const prev = this.entries.get(key) ?? { loading: false, version: 0 };
    this.entries.set(key, { ...prev, ...patch });
    this.emit();
  }

  /** Loads key with fetcher unless it is already loaded or loading. */
  ensure(key: string, fetcher: () => Promise<unknown>) {
    const e = this.entries.get(key);
    if (e && (e.loading || e.data !== undefined || e.error !== undefined)) {
      if (!e.fetcher) e.fetcher = fetcher;
      return;
    }
    void this.load(key, fetcher);
  }

  async load(key: string, fetcher: () => Promise<unknown>) {
    const version = ++this.versions;
    this.put(key, { loading: true, version, fetcher, error: undefined });
    try {
      const data = await fetcher();
      if (this.entries.get(key)?.version === version) this.put(key, { data, loading: false });
    } catch (error) {
      if (this.entries.get(key)?.version === version) this.put(key, { error, loading: false });
    }
  }

  /** Refetches every loaded key starting with one of the prefixes. */
  invalidate(...prefixes: string[]) {
    this.countChange(prefixes);
    for (const [key, e] of this.entries) {
      if (prefixes.some((p) => isUnder(key, p)) && e.fetcher) {
        void this.load(key, e.fetcher);
      }
    }
  }

  /** Optimistically rewrites the data of every loaded key with the prefix. */
  update<T>(prefix: string, fn: (data: T, key: string) => T) {
    for (const [key, e] of this.entries) {
      if (isUnder(key, prefix) && e.data !== undefined) {
        this.put(key, { data: fn(e.data as T, key) });
      }
    }
  }

  /**
   * A request was refused because nobody is signed in: asks again who is there,
   * once for all requests refused together. Whoever reads "me" then sees it.
   */
  recheckSession() {
    const me = this.entries.get("me");
    if (me?.fetcher && me.data !== undefined && !me.loading) void this.load("me", me.fetcher);
  }

  /**
   * Runs a change on the server. Until it is through, every answer under these
   * prefixes counts as being refreshed: it was given before the change.
   */
  async whileSaving<T>(prefixes: string[], work: () => Promise<T>): Promise<T> {
    // A list of its own: two changes at once may name the same one.
    const mine = [...prefixes];
    this.running.add(mine);
    this.countChange(prefixes);
    this.touch(prefixes);
    try {
      return await work();
    } finally {
      this.running.delete(mine);
      this.touch(prefixes);
    }
  }

  /**
   * Runs a change on the server and asks again for everything under these prefixes,
   * also when it failed: the server may have done it, and only its answer was lost.
   */
  change<T>(prefixes: string[], work: () => Promise<T>): Promise<T> {
    return this.whileSaving(prefixes, async () => {
      try {
        return await work();
      } finally {
        this.invalidate(...prefixes);
      }
    });
  }

  /** Runs the work of one line one after the other, whatever became of the work before. */
  inTurn<T>(line: string, work: () => Promise<T>): Promise<T> {
    const turn = (this.lines.get(line) ?? Promise.resolve()).then(work, work);
    this.lines.set(line, turn);
    return turn;
  }

  /** Another number as soon as the answers under this prefix are older than a change. */
  changesOf(prefix: string): number {
    return this.changes.get(prefix) ?? 0;
  }

  private countChange(prefixes: string[]) {
    for (const p of prefixes) this.changes.set(p, this.changesOf(p) + 1);
  }

  isSaving(key: string): boolean {
    return [...this.running].some((prefixes) => prefixes.some((p) => isUnder(key, p)));
  }

  /** Tells the readers of these keys to look again. */
  private touch(prefixes: string[]) {
    for (const key of this.entries.keys())
      if (prefixes.some((p) => isUnder(key, p))) this.put(key, {});
    this.emit(); // also for those who only ask whether something is being saved
  }

  /** Puts something in that did not come from the API. */
  set(key: string, data: unknown) {
    this.put(key, { data, loading: false });
  }

  /** Drops everything (on sign-out). */
  clear() {
    this.entries.clear();
    this.emit();
  }
}

type DataContextValue = { api: ApiClient; cache: QueryCache };

/** The real API client. A 401 from any request makes the cache ask for the session again. */
function watchedClient(cache: QueryCache): ApiClient {
  const send = withDemo((...request) => fetch(...request));
  return createApiClient({
    fetch: async (...request) => {
      const response = await send(...request);
      if (response.status === 401) cache.recheckSession();
      return response;
    },
  });
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({
  children,
  api,
  cache,
}: {
  children: ReactNode;
  api?: ApiClient;
  cache?: QueryCache;
}) {
  const value = useMemo(() => {
    const store = cache ?? new QueryCache();
    return { api: api ?? watchedClient(store), cache: store };
  }, [api, cache]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

function useData(): DataContextValue {
  const v = useContext(DataContext);
  if (!v) throw new Error("useData: missing <DataProvider>");
  return v;
}

export function useApi(): ApiClient {
  return useData().api;
}

export function useCache(): QueryCache {
  return useData().cache;
}

export type QueryResult<T> = {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  /** The data is there but is being loaded again, or a change to it is being saved: it may be out of date. */
  refreshing: boolean;
  refetch: () => void;
};

/**
 * Reads key through the cache. Pass null as the key to wait (e.g. until a
 * date range is known). A key and the fetcher of the same render belong
 * together: when the key changes, the old key keeps its own fetcher, so a later
 * invalidate() never stores the answer for one range under another.
 */
export function useQuery<T>(
  key: string | null,
  fetcher: (api: ApiClient) => Promise<T>,
): QueryResult<T> {
  const { api, cache } = useData();
  const latest = useRef(fetcher);
  // Runs before the effect that asks for the key, so both see the same render.
  useEffect(() => {
    latest.current = fetcher;
  });

  const entry = useSyncExternalStore(
    cache.subscribe,
    () => (key ? cache.snapshot(key) : undefined),
    () => undefined,
  );

  useEffect(() => {
    if (!key) return;
    const own = latest.current;
    cache.ensure(key, () => own(api));
  }, [key, cache, api]);

  const refetch = useCallback(() => {
    if (!key) return;
    const own = latest.current;
    void cache.load(key, () => own(api));
  }, [key, cache, api]);

  return {
    data: entry?.data as T | undefined,
    error: entry?.error,
    loading: key !== null && (entry === undefined || (entry.loading && entry.data === undefined)),
    refreshing: entry?.data !== undefined && (entry.loading || cache.isSaving(key ?? "")),
    refetch,
  };
}
