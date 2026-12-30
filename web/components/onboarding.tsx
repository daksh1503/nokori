"use client";

import { ArrowLeft, ArrowRight, Check, ChevronDown, GraduationCap, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

import { AuthGate, useUser } from "@/components/app-shell";
import { Logo } from "@/components/logo";
import { useReducedMotion } from "@/components/scene";
import { JobForm } from "@/components/settings/job-editor";
import { VacationForm } from "@/components/settings/vacation-editor";
import { Sky } from "@/components/sky";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { ApiError, type PermitStatus, type User } from "@/lib/api";
import { addDays } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useApi, useCache, useQuery } from "@/lib/query";
import { rgb, skyAt } from "@/lib/sky";
import type { Theme } from "@/lib/theme";
import { useTheme } from "@/lib/use-theme";
import { glow, pct } from "@/lib/track";

/** Setting up runs through one day: dawn, morning, dusk, night. */
const HOURS = [6 * 60 + 15, 11 * 60, 17 * 60 + 15, 21 * 60 + 30] as const;
const STEPS = HOURS.length;

/** First sign-in: permit → classes → jobs → vacations. Every step can be skipped. */
export function Onboarding() {
  return (
    <AuthGate>
      <Steps />
    </AuthGate>
  );
}

function Steps() {
  const t = useTranslations("Onboarding");
  const tc = useTranslations("Common");
  const router = useRouter();
  const [step, setStep] = useState(1);
  const top = useRef<HTMLElement>(null);
  const finish = () => router.replace("/home");
  const go = (to: number) => {
    if (to > STEPS) return finish();
    setStep(to);
  };
  // A new question starts at its heading, for the eye and for screen readers.
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo(0, 0);
    top.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [step]);

  const root = useRef<HTMLDivElement>(null);
  const tall = useTall();
  const back = () => go(step - 1);
  const next = () => go(step + 1);
  return (
    <div
      ref={root}
      data-tall={tall}
      className="group/steps app relative isolate flex min-h-dvh flex-1 flex-col overflow-x-clip text-deck-ink"
    >
      <StepSky minute={HOURS[step - 1]!} root={root} />
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-5 pt-4 sm:pt-8">
        <Logo />
        <Button variant="skyGhost" onClick={finish}>
          {tc("skip")}
        </Button>
      </header>
      <main
        id="main"
        ref={top}
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 pt-7 sm:pt-12"
      >
        <DayProgress step={step} />
        <div key={step} className="animate-sheet flex flex-1 flex-col">
          {step === 1 ? <PermitStep onNext={next} /> : null}
          {step === 2 ? (
            <Step title={t("classesTitle")} body={t("classesBody")} onBack={back} onNext={next}>
              <ClassWeek />
            </Step>
          ) : null}
          {step === 3 ? <JobsStep onBack={back} onNext={next} /> : null}
          {step === 4 ? <VacationsStep onBack={back} onNext={finish} /> : null}
        </div>
      </main>
    </div>
  );
}

/** Any Monday: only its weekday names are used. */
const MONDAY = "2026-12-28";

/** A week of class days, already set. */
function ClassWeek() {
  const t = useTranslations("Onboarding");
  const f = useFormat();
  return (
    <div className="mb-2">
      <div aria-hidden="true" className="grid max-w-xl grid-cols-7 gap-1.5 sm:gap-2.5">
        {Array.from({ length: 7 }, (_, i) => addDays(MONDAY, i)).map((d) => (
          <div key={d} className="text-center">
            <div className="flex h-28 items-center justify-center rounded-2xl bg-(image:--strip-y) ring-1 ring-white/20 ring-inset sm:h-36">
              <span className="grid size-9 place-items-center rounded-full bg-white text-deck sm:size-11">
                <GraduationCap className="size-5" />
              </span>
            </div>
            <p className="mt-2 text-xs font-semibold sm:text-sm">{f.date(d, "weekdayShort")}</p>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm font-medium">{t("classesSet")}</p>
    </div>
  );
}

/** Whether the step is longer than the screen, so content scrolls under the buttons. */
function useTall() {
  const [tall, setTall] = useState(false);
  useEffect(() => {
    if (typeof ResizeObserver !== "function") return;
    const el = document.documentElement;
    const measure = () => setTall(el.scrollHeight > window.innerHeight + 1);
    const watch = new ResizeObserver(measure);
    watch.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return tall;
}

const RUN_MS = 800;

/**
 * The sky behind the steps; it runs on to the next hour as you move along.
 * Its colour at the horizon is `--ground`, for the buttons to stand on.
 */
function StepSky({ minute, root }: { minute: number; root: RefObject<HTMLElement | null> }) {
  const reduced = useReducedMotion();
  const theme = useTheme();
  const [now, setNow] = useState(minute);
  const current = useRef(minute);
  useEffect(() => {
    const from = current.current;
    if (from === minute) return;
    const t0 = performance.now();
    let frame = requestAnimationFrame(function run(t) {
      const x = reduced ? 1 : Math.min(1, Math.max(0, (t - t0) / RUN_MS));
      current.current = from + (minute - from) * (1 - Math.pow(1 - x, 3));
      setNow(current.current);
      if (x < 1) frame = requestAnimationFrame(run);
    });
    return () => cancelAnimationFrame(frame);
  }, [minute, reduced]);
  useEffect(() => {
    root.current?.style.setProperty("--ground", rgb(skyAt(now, theme).low));
  }, [now, theme, root]);
  return <Sky minute={now} className="fixed! inset-0 -z-10" />;
}

const dayStrip = (theme: Theme) =>
  `linear-gradient(to right, ${Array.from({ length: 13 }, (_, i) => `${rgb(skyAt(i * 120, theme).mid)} ${pct(i * 120)}`).join(", ")})`;

/** Progress as the day going by: the sun moves from step to step, and sets. */
function DayProgress({ step }: { step: number }) {
  const t = useTranslations("Onboarding");
  const at = HOURS[step - 1]!;
  const theme = useTheme();
  return (
    <div className="mb-8 sm:mb-10">
      <p className="mb-3 text-sm font-semibold text-deck-muted">
        {t("progress", { step, total: STEPS })}
      </p>
      <div aria-hidden="true" className="@container relative h-3">
        <div
          className="absolute inset-0 rounded-full ring-1 ring-white/25 ring-inset"
          style={{ background: dayStrip(theme) }}
        />
        {HOURS.map((h, i) => (
          <span
            key={h}
            className={`absolute top-1/2 size-1.5 -translate-1/2 rounded-full ${i < step ? "bg-white" : "bg-white/45"}`}
            style={{ left: pct(h) }}
          />
        ))}
        <span
          className="absolute top-1/2 left-0 -mt-2.5 -ml-2.5 size-5 transition-transform duration-[800ms] ease-(--ease-out)"
          style={{ transform: `translateX(${(at / 1440) * 100}cqw)` }}
        >
          <span
            className={`absolute inset-0 rounded-full bg-[oklch(0.93_0.09_90)] shadow-[0_0_24px_6px_oklch(0.85_0.13_80/0.6)] transition-opacity duration-500 ${step === STEPS ? "opacity-0" : "opacity-100"}`}
          />
          {/* After dark, it is the moon. */}
          <span
            className={`absolute inset-0 rounded-full bg-[radial-gradient(circle_at_70%_35%,#c9d4f5_0_38%,#f4f7ff_42%)] shadow-[0_0_20px_4px_rgb(190_208_255/0.55)] transition-opacity duration-500 ${step === STEPS ? "opacity-100" : "opacity-0"}`}
          />
        </span>
      </div>
    </div>
  );
}

function Step({
  title,
  body,
  children,
  onBack,
  onNext,
  nextLabel,
}: {
  title: string;
  body: string;
  children?: ReactNode;
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
}) {
  const tc = useTranslations("Common");
  return (
    <section aria-labelledby="step-title" className="flex flex-1 flex-col">
      <h1
        id="step-title"
        tabIndex={-1}
        className="text-[2.25rem] leading-[1.04] font-extrabold tracking-[-0.03em] text-balance outline-none sm:text-[3.25rem]"
      >
        {title}
      </h1>
      <p className="mt-3.5 mb-7 max-w-2xl text-pretty text-deck-muted sm:mt-4 sm:mb-9 sm:text-lg">
        {body}
      </p>
      {children}
      <div className="sticky bottom-0 z-10 -mx-5 mt-auto flex gap-2 px-5 pt-8 pb-[max(20px,env(safe-area-inset-bottom))] group-data-[tall=true]/steps:max-sm:bg-[linear-gradient(to_top,var(--ground)_72%,transparent)] sm:static sm:mt-0 sm:pb-12">
        {onBack ? (
          <Button variant="skyGhost" size="lg" onClick={onBack}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {tc("back")}
          </Button>
        ) : null}
        <Button variant="sky" size="lg" className="max-sm:flex-1 sm:px-7" onClick={onNext}>
          {nextLabel ?? tc("next")}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
}

function PermitStep({ onNext }: { onNext: () => void }) {
  const t = useTranslations("Onboarding");
  const user = useUser();
  const api = useApi();
  const cache = useCache();
  const te = useTranslations("Errors");
  const [value, setValue] = useState<PermitStatus>(user.permitStatus);
  const [error, setError] = useState<string>();
  const options: { v: PermitStatus; title: string; hint: string }[] = [
    { v: "comprehensive", title: t("permitYes"), hint: t("permitYesHint") },
    { v: "none", title: t("permitNo"), hint: t("permitNoHint") },
  ];
  return (
    <Step
      title={t("permitTitle")}
      body={t("permitBody")}
      onNext={async () => {
        if (value !== user.permitStatus) {
          setError(undefined);
          try {
            const u = await api.updateMe({ permitStatus: value });
            cache.update<User>("me", () => u);
          } catch (err) {
            // The no-permit warning on Home depends on this answer.
            setError(err instanceof ApiError ? err.message : te("network"));
            return;
          }
        }
        onNext();
      }}
    >
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">{t("permitTitle")}</legend>
        {options.map(({ v, title, hint }) => {
          const on = value === v;
          return (
            <label
              key={v}
              className={`relative flex cursor-pointer items-start gap-3.5 rounded-3xl p-5 transition-[background-color,transform] duration-150 ease-(--ease-out) active:scale-[0.98] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-white! ${on ? "bg-white text-deck" : "bg-deck-fill ring-1 ring-white/20 ring-inset hover:bg-black/45"}`}
            >
              <input
                type="radio"
                name="permit"
                className="sr-only"
                checked={on}
                onChange={() => setValue(v)}
              />
              <span
                aria-hidden="true"
                className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${on ? "bg-[#0b7d70] text-white" : "ring-2 ring-white/50 ring-inset"}`}
              >
                {on ? <Check className="size-4" strokeWidth={3} /> : null}
              </span>
              <span>
                <span className="block text-lg leading-6 font-bold">{title}</span>
                <span className={`mt-1 block text-sm ${on ? "text-deck/75" : "text-deck-muted"}`}>
                  {hint}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>
      {error ? (
        <p role="alert" className="mt-4 rounded-2xl bg-deck-fill px-4 py-3 font-semibold">
          {te("saveFailed", { message: error })}
        </p>
      ) : null}
    </Step>
  );
}

/** What has been added so far, on the sky. */
const listed =
  "flex min-h-14 items-center gap-3.5 rounded-2xl bg-deck-fill px-4 py-2 ring-1 ring-white/16 ring-inset";
const formCard = "rounded-[28px] bg-card p-5 text-foreground sm:p-7";

export function JobsStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const t = useTranslations("Onboarding");
  const ts = useTranslations("Settings");
  const f = useFormat();
  const jobs = useQuery("jobs", (a) => a.listJobs());
  // Null until the jobs are known. The form then stays until it is done, also
  // when the first job is already in the list but more was typed meanwhile.
  const [adding, setAdding] = useState<boolean | null>(null);
  const list = jobs.data ?? [];
  if (adding === null && !jobs.loading) setAdding(list.length === 0);
  return (
    <Step title={t("jobsTitle")} body={t("jobsBody")} onBack={onBack} onNext={onNext}>
      {list.length ? (
        <ul className="mb-4 grid gap-2">
          {list.map((j) => (
            <li key={j.id} className={listed}>
              <span
                className="h-8 w-1.5 shrink-0 rounded-full"
                style={{ background: glow(j.color), boxShadow: `0 0 14px ${glow(j.color)}` }}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate font-semibold">{j.name}</span>
              <span className="shrink-0 text-sm text-deck-muted tabular-nums">
                {ts("wageValue", { amount: f.yen(j.hourlyWageYen) })}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {adding === null ? null : adding ? (
        <div className={formCard}>
          <JobForm onDone={() => setAdding(false)} />
        </div>
      ) : (
        <Button variant="skyGhost" size="lg" className="self-start" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden="true" />
          {ts("addJob")}
        </Button>
      )}
    </Step>
  );
}

function VacationsStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const t = useTranslations("Onboarding");
  const ts = useTranslations("Settings");
  const f = useFormat();
  const vacations = useQuery("vacations", (a) => a.listVacations());
  const [adding, setAdding] = useState(false);
  const list = vacations.data ?? [];
  return (
    <Step
      title={t("vacationsTitle")}
      body={t("vacationsBody")}
      onBack={onBack}
      onNext={onNext}
      nextLabel={t("finish")}
    >
      <details className="group mb-4 rounded-2xl bg-deck-fill px-4 text-sm ring-1 ring-white/16 ring-inset">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-semibold focus-visible:outline-white! [&::-webkit-details-marker]:hidden">
          {t("vacationsWhy")}
          <ChevronDown
            className="size-4 shrink-0 transition-transform duration-150 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <p className="pb-4 text-deck-muted">{t("vacationsWhyBody")}</p>
      </details>
      {list.length ? (
        <ul className="mb-4 grid gap-2">
          {list.map((v) => (
            <li key={v.id} className={listed}>
              <span
                className="hatch-sky h-8 w-8 shrink-0 rounded-lg bg-white/12"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1 truncate font-semibold">
                {v.label || ts("vacationUnnamed")}
              </span>
              <span className="shrink-0 text-sm text-deck-muted">
                {f.rangeShort(v.startDate, v.endDate)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {adding ? (
        <div className={formCard}>
          <VacationForm onDone={() => setAdding(false)} />
        </div>
      ) : (
        <Button variant="skyGhost" size="lg" className="self-start" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden="true" />
          {ts("addVacation")}
        </Button>
      )}
    </Step>
  );
}
