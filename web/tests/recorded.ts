import { createApiClient, type ApiClient } from "@/lib/api";

import type { AccountName } from "../e2e/accounts";
import { recordingOf } from "../e2e/record";
import { Replay } from "../e2e/replay";

/** The app's own API client over the answers the real API gave for an account. */
export function recordedApi(name: AccountName): ApiClient {
  const replay = new Replay(recordingOf(name));
  return createApiClient({
    baseUrl: "",
    fetch: async (path, { method = "GET", body } = {}) => {
      const asked = {
        method,
        path: String(path),
        body: body ? JSON.parse(String(body)) : undefined,
      };
      const answer = replay.answer(asked);
      if (!answer) throw new Error(`Not recorded: ${method} ${asked.path}`);
      return Response.json(answer.body, { status: answer.status });
    },
  });
}
