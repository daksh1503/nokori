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
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { createApiClient, type ApiClient } from "./api";
import { withDemo } from "./demo";

type Entry = {
  data?: unknown;
  error?: unknown;
  loading: boolean;
  /** Bumped by invalidate(); a fetch that started earlier is ignored. */
  version: number;
  fetcher?: () => Promise<unknown>;
  /** Loading ahead of time: no screen has asked for it yet. */
  ahead?: boolean;
};

export class QueryCache {
  private entries = new Map<string, Entry>();
  private listeners = new Set<() => void>();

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

  /**
   * Loads key with fetcher unless it is already loaded or loading. Loaded
   * `ahead`, a failure is forgotten, so the screen that needs it tries afresh.
   */
  ensure(key: string, fetcher: () => Promise<unknown>, ahead = false) {
    const e = this.entries.get(key);
    if (e && !ahead) e.ahead = false;
    if (e && (e.loading || e.data !== undefined || e.error !== undefined)) {
      if (!e.fetcher) e.fetcher = fetcher;
      return;
    }
    void this.load(key, fetcher, ahead);
  }

  async load(key: string, fetcher: () => Promise<unknown>, ahead = false) {
    const version = (this.entries.get(key)?.version ?? 0) + 1;
    this.put(key, { loading: true, version, fetcher, ahead, error: undefined });
    try {
      const data = await fetcher();
      if (this.entries.get(key)?.version === version) this.put(key, { data, loading: false });
    } catch (error) {
      const e = this.entries.get(key);
      if (e?.version !== version) return;
      if (e.ahead) {
        this.entries.delete(key);
        this.emit();
      } else this.put(key, { error, loading: false });
    }
  }

  /** Refetches every loaded key starting with one of the prefixes. */
  invalidate(...prefixes: string[]) {
    for (const [key, e] of this.entries) {
      if (prefixes.some((p) => key === p || key.startsWith(`${p}:`)) && e.fetcher) {
        void this.load(key, e.fetcher);
      }
    }
  }

  /** Optimistically rewrites the data of every loaded key with the prefix. */
  update<T>(prefix: string, fn: (data: T, key: string) => T) {
    for (const [key, e] of this.entries) {
      if ((key === prefix || key.startsWith(`${prefix}:`)) && e.data !== undefined) {
        this.put(key, { data: fn(e.data as T, key) });
      }
    }
  }

  /** Drops everything (on sign-out). */
  clear() {
    this.entries.clear();
    this.emit();
  }
}

type DataContextValue = { api: ApiClient; cache: QueryCache };

/** The real API client. While there is a demo, it answers instead of the server. */
const ownClient = () => createApiClient({ fetch: withDemo((...request) => fetch(...request)) });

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
  // State, not a memo that React may forget: the client holds the running demo.
  const [own] = useState(() => ({ api: ownClient(), cache: new QueryCache() }));
  const value = useMemo(
    () => ({ api: api ?? own.api, cache: cache ?? own.cache }),
    [api, cache, own],
  );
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

/**
 * Asks again for what may have changed while the page was in the background
 * for a while. What is on screen stays until the answer is there.
 */
export function useRefreshOnReturn(prefixes: readonly string[], afterMs = 5 * 60_000) {
  const cache = useCache();
  const list = prefixes.join(" ");
  useEffect(() => {
    let left = 0;
    const onChange = () => {
      if (document.visibilityState === "hidden") left = Date.now();
      else if (left && Date.now() - left > afterMs) cache.invalidate(...list.split(" "));
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [cache, list, afterMs]);
}

export type QueryResult<T> = {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  /** Asking again; what `data` holds may be out of date. */
  updating: boolean;
  refetch: () => void;
};

/**
 * Reads key through the cache. Pass null as the key to wait (e.g. until a
 * date range is known). The fetcher may change between renders; the latest
 * one is used.
 */
export function useQuery<T>(
  key: string | null,
  fetcher: (api: ApiClient) => Promise<T>,
): QueryResult<T> {
  const { api, cache } = useData();
  const fetchRef = useRef(fetcher);
  useEffect(() => {
    fetchRef.current = fetcher;
  });

  const entry = useSyncExternalStore(
    cache.subscribe,
    () => (key ? cache.snapshot(key) : undefined),
    () => undefined,
  );

  useEffect(() => {
    if (key) cache.ensure(key, () => fetchRef.current(api));
  }, [key, cache, api]);

  const refetch = useCallback(() => {
    if (key) void cache.load(key, () => fetchRef.current(api));
  }, [key, cache, api]);

  return {
    data: entry?.data as T | undefined,
    error: entry?.error,
    loading: key !== null && (entry === undefined || (entry.loading && entry.data === undefined)),
    updating: key !== null && (entry === undefined || entry.loading),
    refetch,
  };
}

/**
 * Loads a key ahead of time (the next month, say) so opening it is instant.
 * Does nothing when it is already loaded or loading.
 */
export function usePrefetch(): (
  key: string,
  fetcher: (api: ApiClient) => Promise<unknown>,
) => void {
  const { api, cache } = useData();
  return useCallback((key, fetcher) => cache.ensure(key, () => fetcher(api), true), [api, cache]);
}

/**
 * Holds on to the last defined value, so a screen keeps showing what it had
 * while the next period loads instead of collapsing to a placeholder.
 */
export function useLatest<T>(value: T | undefined): T | undefined {
  const [kept, setKept] = useState(value);
  if (value !== undefined && value !== kept) setKept(value);
  return value ?? kept;
}
