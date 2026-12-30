"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";

import type { SampleJob } from "./sample";

/** The names of the two sample jobs. */
export function useJobNames(): Record<SampleJob, string> {
  const t = useTranslations("Landing");
  return useMemo(() => ({ konbini: t("jobKonbini"), ramen: t("jobRamen") }), [t]);
}
