"use client";

import type { User } from "@/lib/api";
import { useApi, useCache } from "@/lib/query";

type Change = Partial<Pick<User, "displayName" | "timezone" | "permitStatus">>;

/**
 * Changes something about the student. `hours` are the answers it makes old. When
 * it fails, the server may have done it all the same (the answer was lost), so it
 * is asked quietly who the student is now.
 */
export function useChangeMe(): (change: Change, hours?: string[]) => Promise<void> {
  const api = useApi();
  const cache = useCache();
  const show = (user: User) => cache.update<User>("me", () => user);
  return (change, hours = []) =>
    cache.change(hours, async () => {
      try {
        show(await api.updateMe(change));
      } catch (error) {
        // Another change may be through before this answer: then that one is newer.
        const shown = cache.snapshot("me")?.data;
        const isLatest = () => cache.snapshot("me")?.data === shown;
        void api.me().then(
          (user) => isLatest() && show(user),
          () => undefined,
        );
        throw error;
      }
    });
}
