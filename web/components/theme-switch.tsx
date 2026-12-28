"use client";

import { useTranslations } from "next-intl";
import { useCallback, useSyncExternalStore } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Segmented } from "@/components/ui/segmented";
import { readThemeChoice, saveThemeChoice, subscribeTheme, type ThemeChoice } from "@/lib/theme";

/** The saved theme choice, kept in step with other tabs and the device. */
export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const choice = useSyncExternalStore(subscribeTheme, readThemeChoice, () => "system" as const);
  const set = useCallback((c: ThemeChoice) => saveThemeChoice(c), []);
  return [choice, set];
}

/**
 * Match device / Light / Dark (SPEC §12). `compact` shows icons only; with
 * `labelled` the word "Theme" stands above it.
 */
export function ThemeSwitch({
  compact = false,
  labelled = false,
}: {
  compact?: boolean;
  labelled?: boolean;
}) {
  const t = useTranslations("Theme");
  const [choice, setChoice] = useThemeChoice();
  return (
    <Segmented<ThemeChoice>
      label={t("label")}
      hideLabel={!labelled}
      iconOnly={compact}
      value={choice}
      onChange={setChoice}
      options={[
        { value: "system", label: t("system"), icon: <PixelIcon name="device" /> },
        { value: "light", label: t("light"), icon: <PixelIcon name="sun" /> },
        { value: "dark", label: t("dark"), icon: <PixelIcon name="moon" /> },
      ]}
    />
  );
}
