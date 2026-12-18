"use client";

import {
  Briefcase,
  CalendarRange,
  Globe2,
  LogOut,
  Palmtree,
  Pencil,
  Plus,
  Scale,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { PageHeader, SignOutButton, useUser } from "@/components/app-shell";
import { JobSheet } from "@/components/settings/job-editor";
import { TimezonePicker, zoneOffset } from "@/components/settings/timezone-picker";
import { VacationSheet } from "@/components/settings/vacation-editor";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { SelectField, TextField } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState, ErrorState, Loading, Skeleton } from "@/components/ui/states";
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

export function SettingsPage() {
  const t = useTranslations("Settings");
  return (
    <>
      <PageHeader title={t("title")} />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="grid content-start gap-5">
          <ProfileSection />
          <TimezoneSection />
          <LimitsSection />
        </div>
        <div className="grid content-start gap-5">
          <JobsSection />
          <VacationsSection />
          <AccountSection />
        </div>
      </div>
    </>
  );
}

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

function ProfileSection() {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const user = useUser();
  const updateMe = useUpdateMe();
  const [name, setName] = useState(user.displayName);

  return (
    <Card aria-labelledby="profile">
      <CardHeader id="profile" title={t("profileTitle")} icon={<UserRound className="size-5" />} />
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void updateMe({ displayName: name.trim() }, t("profileSaved"));
        }}
      >
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextField
              id="profile-name"
              label={t("displayName")}
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            disabled={!name.trim() || name.trim() === user.displayName}
          >
            {tc("save")}
          </Button>
        </div>
        <p className="text-sm">
          <span className="text-muted">{t("email")}</span>
          {": "}
          <span className="font-medium">{user.isDemo ? t("demoAccount") : user.email}</span>
        </p>
        <SelectField
          id="profile-language"
          label={t("language")}
          hint={t("languageMore")}
          value="en"
          disabled
        >
          <option value="en">{t("languageEnglish")}</option>
        </SelectField>
        <Segmented<PermitStatus>
          label={t("permit")}
          value={user.permitStatus}
          onChange={(v) => void updateMe({ permitStatus: v }, t("profileSaved"))}
          options={[
            { value: "comprehensive", label: t("permitYes") },
            { value: "none", label: t("permitNo") },
          ]}
        />
      </form>
    </Card>
  );
}

function TimezoneSection() {
  const t = useTranslations("Settings");
  const f = useFormat();
  const user = useUser();
  const cache = useCache();
  const updateMe = useUpdateMe();
  const [open, setOpen] = useState(false);
  return (
    <Card aria-labelledby="timezone">
      <CardHeader id="timezone" title={t("timezoneTitle")} icon={<Globe2 className="size-5" />} />
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold">{user.timezone.replaceAll("_", " ")}</p>
          <p className="text-sm text-muted">{zoneOffset(user.timezone, f.locale)}</p>
        </div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          {t("timezoneChange")}
        </Button>
      </div>
      <p className="mt-3 text-sm text-muted">{t("timezoneBody")}</p>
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
    </Card>
  );
}

function LimitsSection() {
  const limits = useQuery("limits", (a) => a.getLimits());
  if (limits.error) return <ErrorState error={limits.error} onRetry={limits.refetch} />;
  if (!limits.data)
    return (
      <Loading>
        <Skeleton className="h-80 rounded-3xl" />
      </Loading>
    );
  // Keyed by the saved values, so the form resets whenever they change.
  return <LimitsForm key={JSON.stringify(limits.data)} limits={limits.data} />;
}

function LimitsForm({ limits: l }: { limits: LimitSettings }) {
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
    <Card aria-labelledby="limits">
      <CardHeader id="limits" title={t("limitsTitle")} icon={<Scale className="size-5" />} />
      <form onSubmit={save} className="grid gap-5">
        <Segmented<LimitMode>
          label={t("modeLabel")}
          value={mode}
          onChange={setMode}
          options={[
            {
              value: "safe",
              label: t("modeSafe"),
              icon: <ShieldCheck className="size-4" aria-hidden="true" />,
            },
            { value: "standard", label: t("modeStandard") },
          ]}
        />
        <p className="text-sm text-muted">
          {mode === "safe" ? t("modeSafeBody") : t("modeStandardBody")}
        </p>
        {mode === "standard" ? (
          <p
            role="note"
            className="rounded-xl border border-caution/30 bg-caution-soft p-3 text-sm font-medium text-caution"
          >
            {t("modeStandardWarning")}
          </p>
        ) : null}
        <TextField
          id="limits-buffer"
          type="number"
          inputMode="numeric"
          min={min}
          step={5}
          label={t("buffer")}
          value={buffer}
          error={bufferError}
          hint={t("bufferHint", { min })}
          onChange={(e) => setBuffer(e.target.value)}
        />
        <div>
          <p className="mb-2 text-sm font-medium">{t("caps")}</p>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              [t("classCap"), l.classWindowCapMinutes],
              [t("vacationCap"), l.vacationWindowCapMinutes],
              [t("dailyCap"), l.vacationDailyCapMinutes],
            ].map(([label, minutes]) => (
              <div key={label as string} className="rounded-xl bg-surface px-2 py-3">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-lg font-bold tabular-nums">{f.duration(minutes as number)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={busy || !dirty || !!bufferError || buffer === ""}>
            {busy ? tc("saving") : tc("save")}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function JobsSection() {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const f = useFormat();
  const jobs = useQuery("jobs", (a) => a.listJobs());
  const [editing, setEditing] = useState<Job | "new" | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const active = (jobs.data ?? []).filter((j) => !j.archived);
  const archived = (jobs.data ?? []).filter((j) => j.archived);

  return (
    <Card aria-labelledby="jobs-title" id="jobs" className="scroll-mt-20">
      <CardHeader
        id="jobs-title"
        title={t("jobsTitle")}
        icon={<Briefcase className="size-5" />}
        action={
          <Button variant="secondary" onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden="true" />
            {t("addJob")}
          </Button>
        }
      />
      <p className="mb-4 text-sm text-muted">{t("jobsBody")}</p>
      {jobs.error ? (
        <ErrorState error={jobs.error} onRetry={jobs.refetch} />
      ) : !jobs.data ? (
        <Loading>
          <Skeleton className="h-16" />
        </Loading>
      ) : active.length === 0 && archived.length === 0 ? (
        <EmptyState icon={<Briefcase className="size-6" />} title={t("addJob")} />
      ) : (
        <ul className="grid gap-2">
          {[...active, ...(showArchived ? archived : [])].map((j) => (
            <li key={j.id}>
              <button
                type="button"
                onClick={() => setEditing(j)}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border px-3 py-2 text-left hover:bg-surface"
              >
                <span
                  className="size-9 shrink-0 rounded-xl"
                  style={{ background: j.color }}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{j.name}</span>
                  <span className="text-sm text-muted">
                    {j.archived
                      ? tc("join", {
                          a: t("wageValue", { amount: f.yen(j.hourlyWageYen) }),
                          b: t("archived"),
                        })
                      : t("wageValue", { amount: f.yen(j.hourlyWageYen) })}
                  </span>
                </span>
                <Pencil className="size-4 text-muted" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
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
    </Card>
  );
}

function VacationsSection() {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const f = useFormat();
  const vacations = useQuery("vacations", (a) => a.listVacations());
  const [editing, setEditing] = useState<VacationPeriod | "new" | null>(null);
  return (
    <Card aria-labelledby="vacations-title" id="vacations" className="scroll-mt-20">
      <CardHeader
        id="vacations-title"
        title={t("vacationsTitle")}
        icon={<Palmtree className="size-5" />}
        action={
          <Button variant="secondary" onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden="true" />
            {t("addVacation")}
          </Button>
        }
      />
      <p className="mb-4 text-sm text-muted">{t("vacationsBody")}</p>
      {vacations.error ? (
        <ErrorState error={vacations.error} onRetry={vacations.refetch} />
      ) : !vacations.data ? (
        <Loading>
          <Skeleton className="h-16" />
        </Loading>
      ) : vacations.data.length === 0 ? (
        <EmptyState icon={<CalendarRange className="size-6" />} title={t("noVacations")} />
      ) : (
        <ul className="grid gap-2">
          {vacations.data.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => setEditing(v)}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border px-3 py-2 text-left hover:bg-surface"
              >
                <span
                  className="hatch flex size-9 shrink-0 items-center justify-center rounded-xl bg-vacation text-vacation-ink"
                  aria-hidden="true"
                >
                  <Palmtree className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {v.label || t("vacationUnnamed")}
                  </span>
                  <span className="text-sm text-muted">
                    {tc("join", {
                      a: f.range(v.startDate, v.endDate),
                      b: t("vacationDays", { count: daysBetween(v.startDate, v.endDate) + 1 }),
                    })}
                  </span>
                </span>
                <Pencil className="size-4 text-muted" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <VacationSheet
        vacation={editing === "new" ? undefined : (editing ?? undefined)}
        open={editing !== null}
        onClose={() => setEditing(null)}
      />
    </Card>
  );
}

function AccountSection() {
  const t = useTranslations("Settings");
  return (
    <Card aria-labelledby="account">
      <CardHeader id="account" title={t("accountTitle")} icon={<LogOut className="size-5" />} />
      <p className="mb-3 text-sm text-muted">{t("signOutBody")}</p>
      <SignOutButton className="border border-border" />
    </Card>
  );
}
