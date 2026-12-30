import { useTranslations } from "next-intl";
import { useCallback } from "react";

import { ApiError } from "./api";

/** Error codes of the API that have a sentence of their own in Errors.codes. */
const KNOWN = [
  "google_signin_disabled",
  "invalid_address",
  "invalid_branchId",
  "invalid_breakMinutes",
  "invalid_color",
  "invalid_date",
  "invalid_dates",
  "invalid_displayName",
  "invalid_hourlyWageYen",
  "invalid_id_token",
  "invalid_jobId",
  "invalid_label",
  "invalid_limits",
  "invalid_name",
  "invalid_note",
  "invalid_payPeriodCloseDay",
  "invalid_time",
  "invalid_timezone",
  "invalid_transportYenPerShift",
  "job_has_shifts",
  "not_found",
  "overlapping_shift",
  "rate_limited",
] as const;
type Known = (typeof KNOWN)[number];

/** No answer came: the server may have done it all the same. */
export const isLostAnswer = (error: unknown): boolean => error instanceof TypeError;

const isKnown = (code: string): code is Known => (KNOWN as readonly string[]).includes(code);

/** What went wrong, always in our own words: the text of the server is for programmers. */
export function useErrorWords(): (error: unknown) => string {
  const t = useTranslations("Errors");
  return useCallback(
    (error) => {
      if (isLostAnswer(error)) return t("network"); // fetch got no answer
      if (!(error instanceof ApiError)) return t("generic");
      if (isKnown(error.code)) return t(`codes.${error.code}`);
      return t(error.status >= 500 ? "server" : "generic");
    },
    [t],
  );
}
