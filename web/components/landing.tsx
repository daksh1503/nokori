"use client";

import { AlertOctagon, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Led } from "@/components/dot-digits";
import { GoogleSignIn } from "@/components/google-sign-in";
import { DayRows, RulePicture } from "@/components/landing-pictures";
import { Logo } from "@/components/logo";
import {
  RollingWindow,
  SceneMotionToggle,
  useIntro,
  useRolling,
  useSceneMotion,
} from "@/components/scene";
import { Sky } from "@/components/sky";
import { Button } from "@/components/ui/button";
import { gutter } from "@/components/ui/gutter";
import { useRouter } from "@/i18n/navigation";
import { ApiError, type User } from "@/lib/api";
import { useClock } from "@/lib/clock";
import { prepareDemo } from "@/lib/demo";
import { splitMinutes } from "@/lib/duration";
import { SAMPLE_WINDOWS } from "@/lib/landing-sample";
import { useApi, useCache } from "@/lib/query";
import { useSession } from "@/lib/session";

/** The page itself comes first: its sky, its digits and its first moves. */
const PREPARE_AFTER_MS = 1000;

/**
 * Downloads the demo while the page is read, so that it opens at once when it is
 * tapped. `wanted` only while nobody is signed in and nothing is starting.
 */
function usePreparedDemo(wanted: boolean) {
  useEffect(() => {
    if (!wanted) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => (timer = setTimeout(prepareDemo, PREPARE_AFTER_MS));
    if (document.readyState === "complete") soon();
    else window.addEventListener("load", soon, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("load", soon);
    };
  }, [wanted]);
}

/** Starts a demo or a Google session, then opens the app. */
function useStart() {
  const api = useApi();
  const cache = useCache();
  const router = useRouter();
  const t = useTranslations("Auth");
  const [busy, setBusy] = useState<"demo" | "google" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const enter = async (user: User) => {
    cache.update<User>("me", () => user);
    cache.invalidate("me");
    const jobs = await api.listJobs().catch(() => []);
    router.push(jobs.length ? "/home" : "/onboarding");
  };

  return {
    busy,
    error,
    demo: async () => {
      setBusy("demo");
      setError(null);
      try {
        await enter(await api.startDemo());
      } catch (err) {
        setError(err instanceof ApiError && err.status === 429 ? err.message : t("demoFailed"));
        setBusy(null);
      }
    },
    google: async (idToken: string) => {
      setBusy("google");
      setError(null);
      try {
        await enter(await api.signInWithGoogle(idToken));
      } catch {
        setError(t("signInFailed"));
        setBusy(null);
      }
    },
  };
}

/**
 * The landing page (SPEC §9.2): the same sky, LED digits and rolling window
 * as Home, on sample shifts, then the rule in pictures on the page's sheet.
 */
export function Landing() {
  const t = useTranslations("Landing");
  const ta = useTranslations("Auth");
  const tc = useTranslations("Common");
  const session = useSession();
  const router = useRouter();
  const start = useStart();
  usePreparedDemo(session.status === "signedOut" && start.busy === null);
  const clock = useClock("Asia/Tokyo");
  // The page is built ahead of time: it opens at midnight, and the sky runs on to now.
  const minute = clock.now ? clock.minute : 0;

  // Already signed in: go straight to the app.
  useEffect(() => {
    if (session.status === "signedIn") router.replace("/home");
  }, [session.status, router]);

  const demo = (
    <Button variant="sky" size="lg" onClick={start.demo} disabled={start.busy !== null}>
      {start.busy === "demo" ? ta("startingDemo") : ta("tryDemo")}
    </Button>
  );

  const rules = [
    { picture: "any7", title: t("rule1Title"), body: t("rule1Body") },
    { picture: "jobs", title: t("rule2Title"), body: t("rule2Body") },
    { picture: "vacation", title: t("rule3Title"), body: t("rule3Body") },
  ] as const;

  return (
    <div className="app flex min-h-dvh flex-1 flex-col bg-background text-foreground">
      <div className="relative isolate overflow-x-clip pb-7 text-deck-ink forced-color-adjust-none">
        <Sky minute={minute} scene="landing" className="absolute! inset-0 -z-10" />
        <header className={`${gutter} flex min-h-16 items-center lg:min-h-20`}>
          <Logo />
        </header>
        <Instrument>
          <h1 className="text-[2.75rem] leading-[0.98] font-extrabold tracking-[-0.035em] text-balance sm:text-6xl xl:text-7xl">
            {t("headline")}
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-pretty text-deck-muted">
            {t("intro")}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-3">
            {demo}
            <GoogleSignIn onToken={start.google} />
          </div>
          {start.error ? (
            <p
              role="alert"
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-deck-fill px-4 py-3 text-sm font-semibold"
            >
              <AlertOctagon className="size-4 shrink-0 text-deck-over" aria-hidden="true" />
              {start.error}
            </p>
          ) : null}
        </Instrument>
      </div>

      <main id="main" className="relative z-10 -mt-7 flex-1 rounded-[28px] bg-background">
        <section aria-labelledby="rules" className={`${gutter} pt-14 pb-16 lg:pt-20 lg:pb-24`}>
          <h2 id="rules" className={heading}>
            {t("ruleTitle")}
          </h2>
          <ul className="mt-8 grid gap-x-8 gap-y-12 md:grid-cols-3 lg:mt-10">
            {rules.map(({ picture, title, body }) => (
              <li key={picture}>
                <RulePicture kind={picture} />
                <h3 className="mt-5 text-xl font-bold tracking-tight">{title}</h3>
                <p className="mt-1.5 max-w-prose text-pretty text-muted">{body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="features"
          className={`${gutter} grid items-center gap-x-16 gap-y-10 pb-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pb-28`}
        >
          <div>
            <h2 id="features" className={heading}>
              {t("featuresTitle")}
            </h2>
            <ul className="mt-6 divide-y divide-border">
              {[t("feature1"), t("feature2"), t("feature3")].map((body) => (
                <li key={body} className="py-4 text-lg text-pretty">
                  {body}
                </li>
              ))}
            </ul>
          </div>
          <DayRows />
        </section>
      </main>

      {/* The page ends where it began: on the sky. */}
      <div className="-mt-7 bg-[linear-gradient(to_bottom,var(--pane-top),var(--pane-mid)_60%,var(--pane-low))] text-deck-ink forced-color-adjust-none">
        <section
          aria-labelledby="cta"
          className={`${gutter} flex flex-col gap-7 pt-23 pb-16 lg:flex-row lg:items-center lg:justify-between lg:pt-27 lg:pb-20`}
        >
          <div className="max-w-xl">
            <h2 id="cta" className={heading}>
              {t("ctaTitle")}
            </h2>
            <p className="mt-3 text-lg text-pretty text-deck-muted">{t("ctaBody")}</p>
          </div>
          <div className="shrink-0">{demo}</div>
        </section>
        <footer className={gutter}>
          <div className="flex flex-col gap-3 border-t border-deck-line py-7 text-sm text-deck-muted lg:flex-row lg:justify-between lg:gap-8">
            <p className="font-medium text-deck-ink">{tc("disclaimer")}</p>
            <p className="flex items-center gap-2">
              <Smartphone className="size-4 shrink-0" aria-hidden="true" />
              {t("installHint")}
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}

const heading = "text-3xl font-extrabold tracking-[-0.03em] sm:text-4xl";

const ledInk = { ok: "text-deck-ok", caution: "text-deck-caution", over: "text-deck-over" };

/**
 * The words beside the LED digits, over the window both of them read from:
 * each day it rolls on, the hours left in it light up. All of it is a picture
 * of the words beside it, so it is hidden from assistive tech.
 */
function Instrument({ children }: { children: React.ReactNode }) {
  const t = useTranslations("Landing");
  const td = useTranslations("Dashboard");
  const [paused, toggle] = useSceneMotion();
  const roll = useRolling(paused);
  const intro = useIntro("landing");
  const { left, status } = SAMPLE_WINDOWS[roll.day]!;
  const { h, m } = splitMinutes(left);
  return (
    <>
      <div
        className={`${gutter} grid items-center gap-x-16 gap-y-12 pt-6 pb-10 lg:grid-cols-2 lg:pt-8 lg:pb-12`}
      >
        <div className="min-w-0">{children}</div>
        <div aria-hidden="true" className="min-w-0">
          <p className="mb-4 text-lg font-semibold">
            {t(status === "over" ? "ledOver" : "ledLeft")}
          </p>
          <Led
            text={td("flapTime", { h: String(h).padStart(2, "_"), m: String(m).padStart(2, "0") })}
            intro={intro && roll.day === 0}
            className={`transition-colors duration-300 ${ledInk[status]}`}
          />
          <p className="mt-5 text-deck-muted">{t("ledSample")}</p>
        </div>
      </div>
      <div className={`${gutter} flex items-end justify-between gap-4`}>
        <p className="max-w-md text-sm text-pretty text-deck-muted">{t("stripHint")}</p>
        <SceneMotionToggle
          paused={paused}
          onToggle={toggle}
          className="-my-1 shrink-0 bg-black/25 text-white ring-1 ring-white/20 hover:bg-black/40 focus-visible:outline-white"
        />
      </div>
      <RollingWindow {...roll} status={status} />
      <div className="h-6" />
    </>
  );
}
