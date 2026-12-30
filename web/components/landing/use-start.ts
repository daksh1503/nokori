"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { useTown } from "@/components/town/town";
import { useRouter } from "@/i18n/navigation";
import { ApiError, type User } from "@/lib/api";
import { prepareDemo } from "@/lib/demo";
import { useErrorWords } from "@/lib/error-words";
import { useApi, useCache } from "@/lib/query";
import { useSession } from "@/lib/session";

/** The page itself comes first: its pictures and its first moves. */
const PREPARE_AFTER_MS = 1000;

export type Start = {
  /** Which of the two ways in is on its way. */
  busy: "demo" | "google" | null;
  error: string | null;
  demo: () => Promise<void>;
  google: (idToken: string) => Promise<void>;
};

/** The two ways into the town. Who is signed in already goes straight to the street. */
export function useStart(): Start {
  const api = useApi();
  const cache = useCache();
  const router = useRouter();
  const town = useTown();
  const session = useSession();
  const t = useTranslations("Auth");
  const errorWords = useErrorWords();
  const [busy, setBusy] = useState<Start["busy"]>(null);
  const [error, setError] = useState<string | null>(null);

  const isSignedIn = session.status === "signedIn";
  useEffect(() => {
    if (isSignedIn && !busy) router.replace("/home");
  }, [isSignedIn, busy, router]);

  // Nobody is signed in, so the demo may be wanted: it is ready when it is tapped.
  const mayTry = !busy && (session.status === "signedOut" || session.status === "error");
  useEffect(() => {
    if (!mayTry) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => (timer = setTimeout(prepareDemo, PREPARE_AFTER_MS));
    if (document.readyState === "complete") soon();
    else window.addEventListener("load", soon, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("load", soon);
    };
  }, [mayTry]);

  const enter = async (way: "demo" | "google", signIn: () => Promise<User>, failed: string) => {
    setBusy(way);
    setError(null);
    try {
      const user = await signIn();
      // Unknown jobs are not "no jobs": Home says itself when it cannot load.
      const hasJobs = await api.listJobs().then(
        (jobs) => jobs.length > 0,
        () => true,
      );
      cache.update<User>("me", () => user);
      cache.invalidate("me");
      town.go(hasJobs ? "/home" : "/onboarding");
    } catch (err) {
      const tooMany = err instanceof ApiError && err.status === 429;
      setError(tooMany ? errorWords(err) : failed);
      setBusy(null);
    }
  };

  return {
    busy,
    error,
    demo: () => enter("demo", api.startDemo, t("demoFailed")),
    google: (idToken) => enter("google", () => api.signInWithGoogle(idToken), t("signInFailed")),
  };
}
