"use client";

import { BadgeCheck, Briefcase, CircleSlash, GraduationCap, Palmtree, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { AuthGate, useUser } from "@/components/app-shell";
import { Logo } from "@/components/logo";
import { JobForm } from "@/components/settings/job-editor";
import { VacationForm } from "@/components/settings/vacation-editor";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import type { PermitStatus, User } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useApi, useCache, useQuery } from "@/lib/query";

const STEPS = 4;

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
  const finish = () => router.replace("/home");
  const next = () => (step < STEPS ? setStep(step + 1) : finish());

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 pt-5">
        <span className="text-accent-strong">
          <Logo />
        </span>
        <Button variant="ghost" onClick={finish}>
          {tc("skip")}
        </Button>
      </header>
      <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-5 py-6">
        <p className="mb-2 text-sm font-medium text-muted">
          {t("progress", { step, total: STEPS })}
        </p>
        <div className="mb-8 grid grid-cols-4 gap-1.5" aria-hidden="true">
          {Array.from({ length: STEPS }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full ${i < step ? "bg-accent" : "bg-surface"}`}
            />
          ))}
        </div>
        {step === 1 ? <PermitStep onNext={next} /> : null}
        {step === 2 ? (
          <Step
            icon={<GraduationCap className="size-6" />}
            title={t("classesTitle")}
            body={t("classesBody")}
          >
            <Nav onBack={() => setStep(1)} onNext={next} />
          </Step>
        ) : null}
        {step === 3 ? <JobsStep onBack={() => setStep(2)} onNext={next} /> : null}
        {step === 4 ? <VacationsStep onBack={() => setStep(3)} onNext={finish} /> : null}
      </main>
    </div>
  );
}

function Step({
  icon,
  title,
  body,
  children,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby="step-title" className="animate-fade">
      <span
        className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent"
        aria-hidden="true"
      >
        {icon}
      </span>
      <h1 id="step-title" className="text-3xl font-semibold tracking-tight">
        {title}
      </h1>
      <p className="mt-2 mb-6 text-muted">{body}</p>
      {children}
    </section>
  );
}

function Nav({
  onBack,
  onNext,
  nextLabel,
}: {
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
}) {
  const tc = useTranslations("Common");
  return (
    <div className="mt-8 flex gap-2">
      {onBack ? (
        <Button variant="ghost" size="lg" onClick={onBack}>
          {tc("back")}
        </Button>
      ) : null}
      <span className="flex-1" />
      <Button size="lg" onClick={onNext}>
        {nextLabel ?? tc("next")}
      </Button>
    </div>
  );
}

function PermitStep({ onNext }: { onNext: () => void }) {
  const t = useTranslations("Onboarding");
  const user = useUser();
  const api = useApi();
  const cache = useCache();
  const [value, setValue] = useState<PermitStatus>(user.permitStatus);
  const options: { v: PermitStatus; title: string; hint: string; Icon: typeof BadgeCheck }[] = [
    { v: "comprehensive", title: t("permitYes"), hint: t("permitYesHint"), Icon: BadgeCheck },
    { v: "none", title: t("permitNo"), hint: t("permitNoHint"), Icon: CircleSlash },
  ];
  return (
    <Step icon={<BadgeCheck className="size-6" />} title={t("permitTitle")} body={t("permitBody")}>
      <fieldset className="grid gap-3">
        <legend className="sr-only">{t("permitTitle")}</legend>
        {options.map(({ v, title, hint, Icon }) => (
          <label
            key={v}
            className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 border-border bg-card p-4 has-checked:border-accent has-checked:bg-accent-soft has-focus-visible:outline-3 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name="permit"
              className="sr-only"
              checked={value === v}
              onChange={() => setValue(v)}
            />
            <Icon className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="text-sm text-muted">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Nav
        onNext={async () => {
          if (value !== user.permitStatus) {
            const u = await api.updateMe({ permitStatus: value }).catch(() => null);
            if (u) cache.update<User>("me", () => u);
          }
          onNext();
        }}
      />
    </Step>
  );
}

function JobsStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const t = useTranslations("Onboarding");
  const ts = useTranslations("Settings");
  const f = useFormat();
  const jobs = useQuery("jobs", (a) => a.listJobs());
  const [adding, setAdding] = useState(false);
  const list = jobs.data ?? [];
  return (
    <Step icon={<Briefcase className="size-6" />} title={t("jobsTitle")} body={t("jobsBody")}>
      {list.length ? (
        <ul className="mb-4 grid gap-2">
          {list.map((j) => (
            <li
              key={j.id}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2"
            >
              <span
                className="size-8 rounded-lg"
                style={{ background: j.color }}
                aria-hidden="true"
              />
              <span className="flex-1 font-semibold">{j.name}</span>
              <span className="text-sm text-muted">
                {ts("wageValue", { amount: f.yen(j.hourlyWageYen) })}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 text-sm text-muted">{t("jobsEmpty")}</p>
      )}
      {adding || list.length === 0 ? (
        <div className="rounded-3xl border border-border bg-card p-5">
          <JobForm onDone={() => setAdding(false)} />
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden="true" />
          {ts("addJob")}
        </Button>
      )}
      <Nav onBack={onBack} onNext={onNext} />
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
      icon={<Palmtree className="size-6" />}
      title={t("vacationsTitle")}
      body={t("vacationsBody")}
    >
      <details className="mb-5 rounded-2xl bg-surface p-4 text-sm">
        <summary className="min-h-6 cursor-pointer font-semibold">{t("vacationsWhy")}</summary>
        <p className="mt-2 text-muted">{t("vacationsWhyBody")}</p>
      </details>
      {list.length ? (
        <ul className="mb-4 grid gap-2">
          {list.map((v) => (
            <li
              key={v.id}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2"
            >
              <Palmtree className="size-4 text-vacation-ink" aria-hidden="true" />
              <span className="flex-1 font-semibold">{v.label || ts("vacationUnnamed")}</span>
              <span className="text-sm text-muted">{f.range(v.startDate, v.endDate)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {adding ? (
        <div className="rounded-3xl border border-border bg-card p-5">
          <VacationForm onDone={() => setAdding(false)} />
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden="true" />
          {ts("addVacation")}
        </Button>
      )}
      <Nav onBack={onBack} onNext={onNext} nextLabel={t("finish")} />
    </Step>
  );
}
