"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { SignOutButton, useUser } from "@/components/app-shell";
import { JobSheet } from "@/components/settings/job-editor";
import { ThemeSwitch } from "@/components/theme-switch";
import { TimezonePicker, zoneOffset } from "@/components/settings/timezone-picker";
import { VacationSheet } from "@/components/settings/vacation-editor";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { ErrorState, Loading, Skeleton } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import {
  ApiError,
  type Job,
  type LimitMode,
  type LimitSettings,
  type PermitStatus,
  type User,
  type VacationPeriod,
} from "@/lib/api";
import { daysBetween } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useApi, useCache, useQuery } from "@/lib/query";

const SECTIONS = [
  "profile",
  "appearance",
  "timezone",
  "limits",
  "jobs",
  "vacations",
  "account",
] as const;

/**
 * Settings as grouped rows: a heading outside each group, label on the left,
 * value or control on the right. One column, with a section index on desktop.
 */
export function SettingsPage() {
  const t = useTranslations("Settings");
  const titles: Record<(typeof SECTIONS)[number], string> = {
    profile: t("profileTitle"),
    appearance: t("appearanceTitle"),
    timezone: t("timezoneTitle"),
    limits: t("limitsTitle"),
    jobs: t("jobsTitle"),
    vacations: t("vacationsTitle"),
    account: t("accountTitle"),
  };
  return (
    <div className="grid gap-x-12 lg:grid-cols-[180px_minmax(0,640px)]">
      <h1 className="mb-8 text-[2rem] leading-tight font-semibold tracking-[-0.025em] sm:text-4xl lg:col-span-2">
        {t("title")}
      </h1>
      <nav aria-label={t("sectionsNav")} className="hidden lg:block">
        <ul className="sticky top-8 grid gap-1 text-sm">
          {SECTIONS.map((id) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="flex min-h-9 items-center rounded-lg px-3 text-muted hover:bg-card hover:text-foreground"
              >
                {titles[id]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="grid gap-12">
        <ProfileSection title={titles.profile} />
        <AppearanceSection title={titles.appearance} />
        <TimezoneSection title={titles.timezone} />
        <LimitsSection title={titles.limits} />
        <JobsSection title={titles.jobs} />
        <VacationsSection title={titles.vacations} />
        <AccountSection title={titles.account} />
      </div>
    </div>
  );
}

/** A settings section: heading and optional action outside, then the group. */
function Section({
  id,
  title,
  description,
  action,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      <div className="mb-3 flex min-h-11 items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
      {description ? <p className="mt-3 px-1 text-sm text-muted">{description}</p> : null}
    </section>
  );
}

const group = "divide-y divide-border overflow-hidden rounded-2xl bg-card shadow-card";
const rowBase = "flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3";

/** One row: label (and hint) on the left, the value or control on the right. */
function Row({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={rowBase}>
      <div className="min-w-0">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="font-medium">
            {label}
          </label>
        ) : (
          <p className="font-medium">{label}</p>
        )}
        {hint ? <p className="text-sm text-muted">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** A row that opens an editor: name on the left, detail and a chevron on the right. */
function LinkRow({
  onClick,
  marker,
  title,
  detail,
}: {
  onClick: () => void;
  marker: ReactNode;
  title: ReactNode;
  detail: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${rowBase} w-full flex-nowrap text-left transition-colors hover:bg-surface focus-visible:-outline-offset-3`}
    >
      <span className="flex min-w-0 items-center gap-3">
        {marker}
        <span className="truncate font-medium">{title}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2 text-sm text-muted">
        {detail}
        <ChevronRight className="size-4" aria-hidden="true" />
      </span>
    </button>
  );
}

const inputClass =
  "min-h-11 rounded-xl border border-border bg-card px-3 text-base text-foreground focus:border-accent focus:outline-none focus-visible:outline-3 focus-visible:outline-accent aria-[invalid=true]:border-over";

function useUpdateMe() {
  const api = useApi();
  const cache = useCache();
  const toast = useToast();
  const te = useTranslations("Errors");
  return async (
    patch: Partial<Pick<User, "displayName" | "timezone" | "permitStatus">>,
    success: string,
  ) => {
    try {
      const user = await api.updateMe(patch);
      cache.update<User>("me", () => user);
      toast({ kind: "success", message: success });
      return user;
    } catch (err) {
      toast({
        kind: "error",
        message: te("saveFailed", { message: err instanceof ApiError ? err.message : "" }),
      });
      return null;
    }
  };
}

function ProfileSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const user = useUser();
  const updateMe = useUpdateMe();
  const [name, setName] = useState(user.displayName);
  const dirty = name.trim() !== "" && name.trim() !== user.displayName;

  return (
    <Section id="profile" title={title}>
      <div className={group}>
        <form
          className={rowBase}
          onSubmit={(e) => {
            e.preventDefault();
            if (dirty) void updateMe({ displayName: name.trim() }, t("profileSaved"));
          }}
        >
          <label htmlFor="profile-name" className="font-medium">
            {t("displayName")}
          </label>
          <span className="flex min-w-0 items-center gap-2">
            <input
              id="profile-name"
              value={name}
              maxLength={100}
              autoComplete="name"
              onChange={(e) => setName(e.target.value)}
              className={`${inputClass} w-48 sm:w-56`}
            />
            {dirty ? <Button type="submit">{tc("save")}</Button> : null}
          </span>
        </form>
        <Row label={t("email")}>
          <span className="text-muted">{user.isDemo ? t("demoAccount") : user.email}</span>
        </Row>
        <Row label={t("language")} htmlFor="profile-language" hint={t("languageMore")}>
          <select id="profile-language" value="en" disabled className={`${inputClass} pr-8`}>
            <option value="en">{t("languageEnglish")}</option>
          </select>
        </Row>
        <div className="px-5 py-4">
          <div>
            <Segmented<PermitStatus>
              label={t("permit")}
              value={user.permitStatus}
              onChange={(v) => void updateMe({ permitStatus: v }, t("profileSaved"))}
              options={[
                { value: "comprehensive", label: t("permitYes") },
                { value: "none", label: t("permitNo") },
              ]}
            />
          </div>
        </div>
      </div>
    </Section>
  );
}

/** Light, dark or match the device (SPEC §9.1); saved on this device only. */
function AppearanceSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  return (
    <Section id="appearance" title={title}>
      <div className={group}>
        <div className="px-5 py-4">
          <ThemeSwitch labelled />
          <p className="mt-2 text-sm text-muted">{t("themeHint")}</p>
        </div>
      </div>
    </Section>
  );
}

function TimezoneSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const user = useUser();
  const cache = useCache();
  const updateMe = useUpdateMe();
  const [open, setOpen] = useState(false);
  return (
    <Section id="timezone" title={title} description={t("timezoneBody")}>
      <div className={group}>
        <LinkRow
          onClick={() => setOpen(true)}
          marker={null}
          title={user.timezone.replaceAll("_", " ")}
          detail={
            <>
              {zoneOffset(user.timezone, f.locale)}
              <span className="font-semibold text-accent-strong">{t("timezoneChange")}</span>
            </>
          }
        />
      </div>
      <TimezonePicker
        value={user.timezone}
        open={open}
        onClose={() => setOpen(false)}
        onSelect={async (zone) => {
          setOpen(false);
          if (zone === user.timezone) return;
          if (await updateMe({ timezone: zone }, t("timezoneSaved"))) {
            // Every date and time is shown in the new zone: reload them all.
            cache.invalidate("shifts", "status", "calendar");
          }
        }}
      />
    </Section>
  );
}

function LimitsSection({ title }: { title: string }) {
  const limits = useQuery("limits", (a) => a.getLimits());
  if (limits.error)
    return (
      <Section id="limits" title={title}>
        <ErrorState error={limits.error} onRetry={limits.refetch} />
      </Section>
    );
  if (!limits.data)
    return (
      <Loading>
        <Skeleton className="h-80 rounded-2xl" />
      </Loading>
    );
  // Keyed by the saved values, so the form resets whenever they change.
  return <LimitsForm key={JSON.stringify(limits.data)} limits={limits.data} title={title} />;
}

function LimitsForm({ limits: l, title }: { limits: LimitSettings; title: string }) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const te = useTranslations("Errors");
  const f = useFormat();
  const api = useApi();
  const cache = useCache();
  const toast = useToast();
  const [mode, setMode] = useState<LimitMode>(l.mode);
  const [buffer, setBuffer] = useState(String(l.safetyBufferMinutes));
  const [busy, setBusy] = useState(false);

  const min = l.minSafetyBufferMinutes;
  const bufferNum = Number(buffer);
  const bufferError =
    buffer !== "" && (!Number.isInteger(bufferNum) || bufferNum < min)
      ? t("bufferTooSmall", { min })
      : undefined;
  const dirty = mode !== l.mode || bufferNum !== l.safetyBufferMinutes;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bufferError) return;
    setBusy(true);
    try {
      await api.updateLimits({
        mode,
        classWindowCapMinutes: l.classWindowCapMinutes,
        vacationWindowCapMinutes: l.vacationWindowCapMinutes,
        vacationDailyCapMinutes: l.vacationDailyCapMinutes,
        safetyBufferMinutes: bufferNum,
      });
      cache.invalidate("limits", "status", "calendar");
      toast({ kind: "success", message: t("limitsSaved") });
    } catch (err) {
      toast({
        kind: "error",
        message: te("saveFailed", { message: err instanceof ApiError ? err.message : "" }),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section id="limits" title={title}>
      <form onSubmit={save}>
        <div className={group}>
          <div className="px-5 py-4">
            <fieldset>
              <legend className="mb-3 font-medium">{t("modeLabel")}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ["safe", t("modeSafeName"), t("modeSafeShort")],
                    ["standard", t("modeStandard"), t("modeStandardShort")],
                  ] as const
                ).map(([value, name, short]) => (
                  <label
                    key={value}
                    className="relative flex cursor-pointer flex-col gap-1 rounded-xl border border-border p-4 transition-colors hover:bg-surface has-checked:border-accent has-checked:shadow-[inset_0_4px_0_var(--accent)] has-focus-visible:outline-3 has-focus-visible:outline-accent"
                  >
                    <input
                      type="radio"
                      name="limit-mode"
                      value={value}
                      checked={mode === value}
                      onChange={() => setMode(value)}
                      className="sr-only"
                    />
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`grid size-5 place-items-center rounded-full border-2 ${mode === value ? "border-accent" : "border-border"}`}
                      >
                        {mode === value ? (
                          <span className="size-2.5 rounded-full bg-accent" />
                        ) : null}
                      </span>
                      <span className="font-semibold">{name}</span>
                      {value === "safe" ? (
                        <span className="ml-auto rounded-md bg-accent px-2 py-0.5 text-xs font-bold whitespace-nowrap text-accent-foreground">
                          {t("modeRecommended")}
                        </span>
                      ) : null}
                    </span>
                    <span className="pl-7 text-sm text-muted">{short}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="mt-3 text-sm text-muted">
              {mode === "safe" ? t("modeSafeBody") : t("modeStandardBody")}
            </p>
            {mode === "standard" ? (
              <p role="note" className="mt-3 text-sm font-medium text-caution">
                {t("modeStandardWarning")}
              </p>
            ) : null}
          </div>
          <div className={rowBase}>
            <div className="min-w-0">
              <label htmlFor="limits-buffer" className="font-medium">
                {t("bufferLabel")}
              </label>
              <p
                id="limits-buffer-hint"
                className={`text-sm ${bufferError ? "text-over" : "text-muted"}`}
              >
                {bufferError ?? t("bufferHint", { min })}
              </p>
            </div>
            <span className="flex items-center gap-2">
              <input
                id="limits-buffer"
                type="number"
                inputMode="numeric"
                min={min}
                step={5}
                value={buffer}
                aria-invalid={!!bufferError}
                aria-describedby="limits-buffer-hint"
                onChange={(e) => setBuffer(e.target.value)}
                className={`${inputClass} w-24 text-right tabular-nums`}
              />
              <span className="text-sm text-muted">{t("minutesUnit")}</span>
            </span>
          </div>
          {[
            [t("classCap"), l.classWindowCapMinutes],
            [t("vacationCap"), l.vacationWindowCapMinutes],
            [t("dailyCap"), l.vacationDailyCapMinutes],
          ].map(([label, minutes]) => (
            <Row key={label as string} label={label} hint={t("capReadOnly")}>
              <span className="text-lg font-semibold tabular-nums">
                {f.duration(minutes as number)}
              </span>
            </Row>
          ))}
        </div>
        <div className="mt-4 flex justify-end">
          <Button type="submit" disabled={busy || !dirty || !!bufferError || buffer === ""}>
            {busy ? tc("saving") : tc("save")}
          </Button>
        </div>
      </form>
    </Section>
  );
}

function JobsSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const f = useFormat();
  const jobs = useQuery("jobs", (a) => a.listJobs());
  const [editing, setEditing] = useState<Job | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const active = (jobs.data ?? []).filter((j) => !j.archived);
  const archived = (jobs.data ?? []).filter((j) => j.archived);

  return (
    <Section
      id="jobs"
      title={title}
      description={t("jobsBody")}
      action={
        <Button variant="ghost" className="text-accent-strong" onClick={() => setEditing("new")}>
          <Plus className="size-4" aria-hidden="true" />
          {t("addJob")}
        </Button>
      }
    >
      {jobs.error ? (
        <ErrorState error={jobs.error} onRetry={jobs.refetch} />
      ) : !jobs.data ? (
        <Loading>
          <Skeleton className="h-28 rounded-2xl" />
        </Loading>
      ) : active.length === 0 && archived.length === 0 ? (
        <div className={`${group} px-5 py-6 text-sm text-muted`}>{t("noJobs")}</div>
      ) : (
        <div className={group}>
          {[...active, ...(showArchived ? archived : [])].map((j) => (
            <LinkRow
              key={j.id}
              onClick={() => setEditing(j)}
              marker={
                <span
                  className="grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white"
                  style={{ background: j.color }}
                  aria-hidden="true"
                >
                  {j.name.trim().charAt(0).toUpperCase()}
                </span>
              }
              title={j.name}
              detail={
                j.archived
                  ? tc("join", {
                      a: t("wageValue", { amount: f.yen(j.hourlyWageYen) }),
                      b: t("archived"),
                    })
                  : t("wageValue", { amount: f.yen(j.hourlyWageYen) })
              }
            />
          ))}
        </div>
      )}
      {archived.length > 0 ? (
        <Button
          variant="ghost"
          className="mt-2 text-sm text-muted"
          onClick={() => setShowArchived((s) => !s)}
          aria-expanded={showArchived}
        >
          {t("showArchived", { count: archived.length })}
        </Button>
      ) : null}
      <JobSheet
        job={editing === "new" ? undefined : (editing ?? undefined)}
        open={editing !== null}
        onClose={() => setEditing(null)}
      />
    </Section>
  );
}

function VacationsSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const vacations = useQuery("vacations", (a) => a.listVacations());
  const [editing, setEditing] = useState<VacationPeriod | "new" | null>(null);
  return (
    <Section
      id="vacations"
      title={title}
      description={t("vacationsBody")}
      action={
        <Button variant="ghost" className="text-accent-strong" onClick={() => setEditing("new")}>
          <Plus className="size-4" aria-hidden="true" />
          {t("addVacation")}
        </Button>
      }
    >
      {vacations.error ? (
        <ErrorState error={vacations.error} onRetry={vacations.refetch} />
      ) : !vacations.data ? (
        <Loading>
          <Skeleton className="h-16 rounded-2xl" />
        </Loading>
      ) : vacations.data.length === 0 ? (
        <div className={`${group} px-5 py-6 text-sm text-muted`}>{t("noVacations")}</div>
      ) : (
        <div className={group}>
          {vacations.data.map((v) => (
            <LinkRow
              key={v.id}
              onClick={() => setEditing(v)}
              marker={
                <span
                  className="hatch size-3 shrink-0 rounded-full bg-vacation ring-1 ring-vacation-ink/40"
                  aria-hidden="true"
                />
              }
              title={v.label || t("vacationUnnamed")}
              detail={
                <>
                  <span className="tabular-nums">{f.range(v.startDate, v.endDate)}</span>
                  <span className="hidden sm:inline">
                    {t("vacationDays", { count: daysBetween(v.startDate, v.endDate) + 1 })}
                  </span>
                </>
              }
            />
          ))}
        </div>
      )}
      <VacationSheet
        vacation={editing === "new" ? undefined : (editing ?? undefined)}
        open={editing !== null}
        onClose={() => setEditing(null)}
      />
    </Section>
  );
}

function AccountSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  return (
    <Section id="account" title={title} description={t("signOutBody")}>
      <div className={group}>
        <SignOutButton className="min-h-14! w-full justify-start! rounded-none! px-5! hover:bg-surface" />
      </div>
    </Section>
  );
}
