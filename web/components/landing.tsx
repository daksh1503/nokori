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
      <section className="relative overflow-hidden bg-brand text-brand-ink">
        <Contours />
        <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <Logo className="text-brand-ink" />
        </header>
        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pt-6 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:pt-12 lg:pb-24">
          <div className="min-w-0">
            <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              {t("headline")}
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-brand-ink/85">{t("intro")}</p>
            <div className="mt-8 rounded-3xl bg-card p-4 text-foreground shadow-card sm:inline-block sm:p-5">
              {actions}
            </div>
          </div>
          <PhoneMockup />
        </div>
      </section>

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

/** Soft contour lines behind the hero: calm, a little like a map of hours. */
function Contours() {
  return (
    <svg
      className="pointer-events-none absolute inset-0 size-full opacity-[0.14]"
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 800 500"
    >
      {Array.from({ length: 9 }, (_, i) => (
        <circle
          key={i}
          cx="640"
          cy="120"
          r={60 + i * 55}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      ))}
    </svg>
  );
}

/** A static picture of the dashboard on a phone (text from messages). */
function PhoneMockup() {
  const t = useTranslations("Landing");
  const bars = [
    { h: 30, c: "#0F766E" },
    { h: 30, c: "#0F766E" },
    { h: 55, c: "#C2410C" },
    { h: 0, c: "" },
    { h: 55, c: "#0F766E" },
    { h: 85, c: "#C2410C" },
    { h: 70, c: "#0F766E" },
  ];
  return (
    <figure
      className="relative mx-auto w-full max-w-[300px]"
      aria-label={t("mockupLabel")}
      role="img"
    >
      <div className="rounded-[2.75rem] bg-[#0b1513] p-3 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)] ring-1 ring-white/10">
        <div className="overflow-hidden rounded-[2.2rem] bg-[#f3f6f5] text-[#0f1f1c]">
          <div className="mx-auto mt-2 h-5 w-24 rounded-full bg-[#0b1513]" />
          <div className="space-y-3 p-4">
            <div className="rounded-2xl bg-white p-4 shadow-sm">
              <svg viewBox="0 0 200 170" className="mx-auto w-40">
                <path
                  d="M 42 158 A 82 82 0 1 1 158 158"
                  fill="none"
                  stroke="#e9efed"
                  strokeWidth="18"
                  strokeLinecap="round"
                />
                <path
                  d="M 42 158 A 82 82 0 1 1 158 158"
                  fill="none"
                  stroke="#b43d0a"
                  strokeOpacity="0.18"
                  strokeWidth="18"
                  strokeDasharray="0 357 30 0"
                />
                <path
                  d="M 42 158 A 82 82 0 1 1 158 158"
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth="18"
                  strokeLinecap="round"
                  strokeDasharray="324 400"
                />
                <text
                  x="100"
                  y="98"
                  textAnchor="middle"
                  fontSize="30"
                  fontWeight="700"
                  fill="#0b5953"
                >
                  {t("mockupHours")}
                </text>
                <text x="100" y="122" textAnchor="middle" fontSize="13" fill="#4a5a56">
                  {t("mockupLeft")}
                </text>
              </svg>
              <p className="mt-1 text-center text-[11px] font-semibold">{t("mockupRule")}</p>
              <p className="text-center text-[10px] text-[#4a5a56]">{t("mockupWindow")}</p>
            </div>
            <div className="rounded-2xl bg-white p-3 shadow-sm">
              <p className="mb-2 text-[11px] font-semibold">{t("mockupNext7")}</p>
              <div className="grid h-14 grid-cols-7 items-end gap-1">
                {bars.map((b, i) => (
                  <div key={i} className="flex h-full items-end rounded-md bg-[#e9efed]">
                    <div
                      className="w-full rounded-md"
                      style={{ height: `${b.h}%`, background: b.c }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-3 text-[10px] text-[#4a5a56]">
                <span className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-[#0F766E]" />
                  {t("mockupShift1")}
                </span>
                <span className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-[#C2410C]" />
                  {t("mockupShift2")}
                </span>
              </div>
            </div>
            <div className="rounded-2xl bg-white p-3 shadow-sm">
              <p className="text-[11px] font-semibold">{t("mockupBusiest")}</p>
              <p className="text-lg font-semibold">{t("mockupBusiestValue")}</p>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}
