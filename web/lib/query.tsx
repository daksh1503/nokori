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

type Entry = {
  data?: unknown;
  error?: unknown;
  loading: boolean;
  /** Bumped by invalidate(); a fetch that started earlier is ignored. */
  version: number;
  fetcher?: () => Promise<unknown>;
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
    const version = (this.entries.get(key)?.version ?? 0) + 1;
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
  const value = useMemo(
    () => ({ api: api ?? createApiClient(), cache: cache ?? new QueryCache() }),
    [api, cache],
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

export type QueryResult<T> = {
  data: T | undefined;
  error: unknown;
  loading: boolean;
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
    refetch,
  };
}
