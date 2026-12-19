"use client";

import {
  CalendarDays,
  CalendarRange,
  Layers,
  ShieldQuestion,
  Smartphone,
  Sun,
  Zap,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { GoogleSignIn } from "@/components/google-sign-in";
import { Logo } from "@/components/logo";
import { RollingWindow, SceneMotionToggle, useSceneMotion } from "@/components/scene";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { ApiError, type User } from "@/lib/api";
import { useApi, useCache } from "@/lib/query";
import { useSession } from "@/lib/session";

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

export function Landing() {
  const t = useTranslations("Landing");
  const ta = useTranslations("Auth");
  const tc = useTranslations("Common");
  const session = useSession();
  const router = useRouter();
  const start = useStart();

  // Already signed in: go straight to the app.
  useEffect(() => {
    if (session.status === "signedIn") router.replace("/home");
  }, [session.status, router]);

  const actions = (
    <div className="flex flex-col items-start gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" onClick={start.demo} disabled={start.busy !== null}>
          <Zap className="size-5" aria-hidden="true" />
          {start.busy === "demo" ? ta("startingDemo") : ta("tryDemo")}
        </Button>
        <GoogleSignIn onToken={start.google} />
      </div>
      {start.error ? (
        <p role="alert" className="text-sm font-medium text-over">
          {start.error}
        </p>
      ) : null}
    </div>
  );

  const rules = [
    { Icon: CalendarRange, title: t("rule1Title"), body: t("rule1Body") },
    { Icon: Layers, title: t("rule2Title"), body: t("rule2Body") },
    { Icon: Sun, title: t("rule3Title"), body: t("rule3Body") },
  ];
  const features = [
    { Icon: Zap, body: t("feature1") },
    { Icon: ShieldQuestion, body: t("feature2") },
    { Icon: CalendarDays, body: t("feature3") },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <section className="relative overflow-hidden">
        <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <Logo />
        </header>
        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pt-4 pb-12 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:pt-8 lg:pb-16">
          <div className="min-w-0">
            <h1 className="text-4xl leading-[1.05] font-extrabold tracking-[-0.03em] text-balance sm:text-5xl lg:text-6xl">
              {t("headline")}
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">{t("intro")}</p>
            <div className="mt-8 rounded-3xl bg-card p-4 text-foreground shadow-card sm:inline-block sm:p-5">
              {actions}
            </div>
          </div>
          <PhoneMockup />
        </div>
      </section>
      <HeroScene />

      <main id="main" className="flex-1">
        <section aria-labelledby="rules" className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8">
          <h2 id="rules" className="text-3xl font-semibold tracking-tight">
            {t("ruleTitle")}
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {rules.map(({ Icon, title, body }) => (
              <div key={title} className="rounded-3xl border border-border bg-card p-6 shadow-card">
                <span
                  className="mb-4 flex size-11 items-center justify-center rounded-2xl bg-accent-soft text-accent"
                  aria-hidden="true"
                >
                  <Icon className="size-5" />
                </span>
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-muted">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="features" className="bg-card">
          <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <h2 id="features" className="text-3xl font-semibold tracking-tight">
              {t("featuresTitle")}
            </h2>
            <ul className="grid gap-4">
              {features.map(({ Icon, body }) => (
                <li key={body} className="flex items-start gap-4">
                  <span
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground"
                    aria-hidden="true"
                  >
                    <Icon className="size-5" />
                  </span>
                  <p className="pt-2 text-lg">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="cta" className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8">
          <div className="flex flex-col gap-6 rounded-3xl bg-accent-soft p-6 sm:p-10 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <h2 id="cta" className="text-2xl font-semibold tracking-tight text-accent-strong">
                {t("ctaTitle")}
              </h2>
              <p className="mt-2 text-foreground">{t("ctaBody")}</p>
            </div>
            <Button size="lg" onClick={start.demo} disabled={start.busy !== null}>
              <Zap className="size-5" aria-hidden="true" />
              {start.busy === "demo" ? ta("startingDemo") : ta("tryDemo")}
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-muted sm:px-8">
          <p className="flex items-center gap-2">
            <Smartphone className="size-4 shrink-0" aria-hidden="true" />
            {t("installHint")}
          </p>
          <p className="font-medium text-foreground">{tc("disclaimer")}</p>
        </div>
      </footer>
    </div>
  );
}

/** The rolling-window ribbon under the hero, with its words and pause button. */
function HeroScene() {
  const t = useTranslations("Landing");
  const [paused, toggle] = useSceneMotion();
  return (
    <section aria-labelledby="window" className="border-y border-border bg-card">
      <div className="mx-auto w-full max-w-6xl px-5 pt-12 sm:px-8">
        <div className="flex items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 id="window" className="text-3xl font-semibold tracking-tight text-balance">
              {t("windowTitle")}
            </h2>
            <p className="mt-3 text-lg leading-relaxed text-muted">{t("windowBody")}</p>
          </div>
          <SceneMotionToggle
            paused={paused}
            onToggle={toggle}
            className="shrink-0 border border-border text-foreground hover:bg-surface"
          />
        </div>
      </div>
      <div className="mx-auto max-w-[1600px] pb-8">
        <RollingWindow paused={paused} />
      </div>
    </section>
  );
}

/** A static picture of Home on a phone, in the train-line style (text from messages). */
function PhoneMockup() {
  const t = useTranslations("Landing");
  const stations = [
    {
      range: t("mockupS1Range"),
      hours: "20",
      note: t("mockupS1Note"),
      color: "var(--accent)",
      fill: 71,
    },
    {
      range: t("mockupS2Range"),
      hours: "27",
      note: t("mockupS2Note"),
      color: "var(--caution-mark)",
      fill: 96,
    },
    {
      range: t("mockupS3Range"),
      hours: "18",
      note: t("mockupS3Note"),
      color: "var(--accent)",
      fill: 64,
    },
    {
      range: t("mockupS4Range"),
      hours: "12",
      note: t("mockupS4Note"),
      color: "var(--accent)",
      fill: 43,
    },
  ];
  return (
    <figure
      className="relative z-10 mx-auto w-full max-w-[300px]"
      aria-label={t("mockupLabel")}
      role="img"
    >
      <div className="rounded-[2.75rem] bg-[#101214] p-3 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.45)] ring-1 ring-black/10">
        <div className="overflow-hidden rounded-[2.2rem] bg-[#fbfbfa] text-[#101214]">
          <div className="mx-auto mt-2 h-5 w-24 rounded-full bg-[#101214]" />
          <div className="space-y-3 p-3">
            <div className="rounded-2xl bg-[#101214] p-4 text-white">
              <p className="text-[10px] text-[#a3abb1]">{t("mockupBoard")}</p>
              <p className="mt-1 text-lg leading-tight font-extrabold">{t("mockupAnswer")}</p>
              <p className="mt-2 inline-block rounded-md bg-[#23272b] px-2 py-1 text-[10px] font-bold text-[#f6c45a] ring-1 ring-[#f6c45a]/40">
                {t("mockupChip")}
              </p>
            </div>
            <div className="px-1">
              <p className="mb-1 text-xs font-bold">{t("mockupLine")}</p>
              <ol className="relative">
                {stations.map((s, i) => (
                  <li key={s.range} className="relative flex items-center gap-2.5 py-1">
                    {i < stations.length - 1 ? (
                      <span
                        className="absolute top-1/2 left-[13px] h-full w-1.5 rounded-full"
                        style={{
                          background: `linear-gradient(${s.color} 0 50%, ${stations[i + 1]!.color} 50%)`,
                        }}
                      />
                    ) : null}
                    <span
                      className="relative z-10 grid size-8 shrink-0 place-items-center rounded-full border-4 bg-white text-[10px] font-extrabold"
                      style={{ borderColor: s.color }}
                    >
                      {s.hours}
                    </span>
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block text-[11px] font-semibold">{s.range}</span>
                      <span className="block text-[10px] text-[#5c646b]">{s.note}</span>
                    </span>
                    <span className="h-1.5 w-12 overflow-hidden rounded-full bg-[#eef0f0]">
                      <span
                        className="block h-full rounded-full"
                        style={{ width: `${s.fill}%`, background: s.color }}
                      />
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
