"use client";

import { useTranslations } from "next-intl";

import { PageBody, PageSky, PageTitle, SignOutButton } from "@/components/app-shell";
import { DeviceSection } from "@/components/settings/device";
import { JobsSection } from "@/components/settings/jobs";
import { LimitsSection } from "@/components/settings/limits";
import { ProfileSection } from "@/components/settings/profile";
import { Section, SectionNav, type SectionId } from "@/components/settings/section";
import { VacationsSection } from "@/components/settings/vacations";
import { useQuery } from "@/lib/query";

/**
 * Settings (SPEC §12.13), in order of what each part affects: your limits,
 * jobs and vacations change what you can work; the rest changes how Nokori
 * looks. Everything on the page saves as it is changed.
 */
export function SettingsPage() {
  const t = useTranslations("Settings");
  const limits = useQuery("limits", (a) => a.getLimits());
  const jobs = useQuery("jobs", (a) => a.listJobs());
  const vacations = useQuery("vacations", (a) => a.listVacations());
  const ready = !limits.loading && !jobs.loading && !vacations.loading;

  const titles: Record<SectionId, string> = {
    limits: t("limitsTitle"),
    jobs: t("jobsTitle"),
    vacations: t("vacationsTitle"),
    profile: t("profileTitle"),
    appearance: t("appearanceTitle"),
    account: t("accountTitle"),
  };
  return (
    <>
      <PageSky>
        <PageTitle title={t("title")} sub={t("subtitle")} />
      </PageSky>
      <PageBody>
        <div className="lg:grid lg:grid-cols-[184px_minmax(0,1fr)] lg:gap-x-12 xl:gap-x-16">
          <SectionNav titles={titles} ready={ready} />
          <div className="grid min-w-0 grid-cols-1 gap-14 lg:gap-18">
            <LimitsSection title={titles.limits} />
            <JobsSection title={titles.jobs} />
            <VacationsSection title={titles.vacations} />
            <ProfileSection title={titles.profile} />
            <DeviceSection title={titles.appearance} />
            <Section
              id="account"
              title={titles.account}
              sub={t("signOutBody")}
              action={<SignOutButton className="border border-border bg-card hover:bg-surface" />}
            />
          </div>
        </div>
      </PageBody>
    </>
  );
}
