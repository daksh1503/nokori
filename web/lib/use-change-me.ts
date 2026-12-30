"use client";

import type { User } from "@/lib/api";
import { useApi, useCache } from "@/lib/query";

type Change = Partial<Pick<User, "displayName" | "timezone" | "permitStatus">>;

/** Only what was changed: the rest of a late answer may be older than another change. */
const taken = (change: Change, saved: User): Change =>
  Object.fromEntries((Object.keys(change) as (keyof Change)[]).map((k) => [k, saved[k]]));

/**
 * Changes something about the student. `hours` are the answers it makes old. When
 * it fails, the server may have done it all the same (the answer was lost), so it
 * is asked again who the student is now.
 */
export function useChangeMe(): (change: Change, hours?: string[]) => Promise<void> {
  const api = useApi();
  const cache = useCache();
  const show = (news: Partial<User>) => {
    cache.update<User>("me", (user) => ({ ...user, ...news }));
    // An answer that is still on its way may have been given before this change.
    if (cache.snapshot("me")?.loading) cache.invalidate("me");
  };
  return (change, hours = []) => {
    const save = async () => {
      try {
        show(taken(change, await api.updateMe(change)));
      } catch (error) {
        cache.invalidate("me");
        throw error;
      }
    };
    // The same thing changed twice: one after the other, so that the last choice stays.
    return cache.inTurn(`me:${Object.keys(change).join()}`, () => cache.change(hours, save));
  };
}
