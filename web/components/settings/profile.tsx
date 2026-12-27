"use client";

import { ChevronRight, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";

import { useUser } from "@/components/app-shell";
import { Segmented } from "@/components/ui/segmented";
import type { PermitStatus, User } from "@/lib/api";
import { useClock } from "@/lib/clock";
import { useFormat } from "@/lib/format";
import { useApi, useCache } from "@/lib/query";
import { pct } from "@/lib/track";

import { useSaveFields } from "./saving";
import { landing, Section } from "./section";
import { TimezonePicker, zoneOffset } from "./timezone-picker";

/** Saves part of the profile: shown at once, put back if it fails. */
function useSaveProfile() {
  const api = useApi();
  const send = useCallback(
    (_: User, { displayName, timezone, permitStatus }: Partial<User>) =>
      api.updateMe({ displayName, timezone, permitStatus }),
    [api],
  );
  return useSaveFields<User>("me", send);
}

export function ProfileSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  const user = useUser();
  const cache = useCache();
  const [state, change] = useSaveProfile();
  const none = user.permitStatus === "none";

  return (
    <Section id="profile" title={title} state={state}>
      <div className="rounded-3xl bg-card shadow-card lg:grid lg:grid-cols-2">
        <div className="grid grid-cols-1 content-start gap-6 p-5 sm:p-7">
          <NameField
            saved={user.displayName}
            onSave={(displayName) => void change({ displayName })}
          />
          <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
            <div className="min-w-0">
              <dt className="text-sm font-medium">{t("email")}</dt>
              <dd className="mt-1 wrap-anywhere text-muted">
                {user.isDemo ? t("demoAccount") : user.email}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium">{t("language")}</dt>
              <dd className="mt-1 text-muted">{t("languageEnglish")}</dd>
            </div>
          </dl>
        </div>
        <div className="grid grid-cols-1 content-start gap-6 border-rule p-5 max-lg:border-t sm:p-7 lg:border-l">
          <div>
            <Segmented<PermitStatus>
              label={t("permit")}
              value={user.permitStatus}
              onChange={(permitStatus) => void change({ permitStatus })}
              options={[
                { value: "comprehensive", label: t("permitYes") },
                { value: "none", label: t("permitNo") },
              ]}
            />
            {none ? (
              <p
                role="note"
                className="mt-3 flex gap-2 text-sm font-semibold text-pretty text-caution"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t("permitNoneNote")}
              </p>
            ) : null}
          </div>
          <TimezoneField
            zone={user.timezone}
            onSave={async (timezone) => {
              // Every date and time is shown in the new zone: reload them all.
              if (await change({ timezone })) cache.invalidate("shifts", "status", "calendar");
            }}
          />
        </div>
      </div>
    </Section>
  );
}

/** Saves on Enter or when you leave the field; Escape puts the name back. */
export function NameField({ saved, onSave }: { saved: string; onSave: (name: string) => void }) {
  const t = useTranslations("Settings");
  const [name, setName] = useState(saved);
  const [problem, setProblem] = useState(false);
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    setName(saved);
  }

  const commit = () => {
    const next = name.trim();
    setProblem(!next);
    setName(next || saved);
    if (next && next !== saved) onSave(next);
  };

  return (
    <div>
      <label htmlFor="profile-name" className="text-sm font-medium">
        {t("displayName")}
      </label>
      <input
        id="profile-name"
        value={name}
        maxLength={100}
        autoComplete="name"
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? "profile-name-error" : undefined}
        onChange={(e) => {
          setProblem(false);
          setName(e.target.value);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) commit();
          if (e.key === "Escape") {
            setProblem(false);
            setName(saved);
          }
        }}
        className="mt-1.5 min-h-12 w-full rounded-xl border border-field bg-background px-4 text-lg font-semibold text-foreground focus:border-accent aria-[invalid=true]:border-over"
      />
      {problem ? (
        <p id="profile-name-error" role="alert" className="mt-1.5 text-sm font-medium text-over">
          {t("nameNeeded")}
        </p>
      ) : null}
    </div>
  );
}

/** The time zone as a day of sky, with the time it is there now. */
function TimezoneField({ zone, onSave }: { zone: string; onSave: (zone: string) => void }) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const clock = useClock(zone);
  return (
    <div id="timezone" className={landing}>
      <p id="timezone-label" className="text-sm font-medium">
        {t("timezoneTitle")}
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-describedby="timezone-label"
        className="group mt-1.5 block w-full overflow-hidden rounded-2xl border border-field text-left transition-colors duration-150 hover:border-accent"
      >
        <span
          aria-hidden="true"
          className="relative block h-9"
          style={{ background: "var(--strip-x)" }}
        >
          <span
            className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground"
            style={{ left: pct(clock.minute) }}
          />
        </span>
        <span className="flex min-h-14 items-center gap-3 px-4 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{zone.replaceAll("_", " ")}</span>
            <span className="block text-sm text-muted tabular-nums">
              {t("timezoneNow", { time: clock.time, offset: zoneOffset(zone, f.locale) })}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-accent-strong">
            {t("timezoneChange")}
            <ChevronRight
              className="size-4 transition-transform duration-150 ease-(--ease-out) group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </span>
      </button>
      <TimezonePicker
        value={zone}
        open={open}
        onClose={() => setOpen(false)}
        onSelect={(next) => {
          setOpen(false);
          if (next !== zone) onSave(next);
        }}
      />
    </div>
  );
}
