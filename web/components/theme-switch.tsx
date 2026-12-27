"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useSyncExternalStore } from "react";

import { Segmented } from "@/components/ui/segmented";
import { readThemeChoice, saveThemeChoice, subscribeTheme, type ThemeChoice } from "@/lib/theme";

/** The saved theme choice, kept in step with other tabs and the device. */
export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const choice = useSyncExternalStore(subscribeTheme, readThemeChoice, () => "system" as const);
  const set = useCallback((c: ThemeChoice) => saveThemeChoice(c), []);
  return [choice, set];
}

/**
 * Match device / Light / Dark (SPEC §9.1). `rail` stacks the icons for the
 * desktop rail; Settings shows the words and, with `labelled`, the "Theme" label.
 */
export function ThemeSwitch({
  compact = false,
  rail = false,
  labelled = false,
}: {
  compact?: boolean;
  /** Stacked icons in white ink, for the desktop rail. */
  rail?: boolean;
  labelled?: boolean;
}) {
  const t = useTranslations("Theme");
  const [choice, setChoice] = useThemeChoice();
  const icon = "size-4 shrink-0";
  return (
    <Segmented<ThemeChoice>
      label={t("label")}
      hideLabel={!labelled}
      iconOnly={compact || rail}
      vertical={rail}
      tone={rail ? "sky" : "page"}
      value={choice}
      onChange={setChoice}
      options={[
        {
          value: "system",
          label: t("system"),
          icon: <Monitor className={icon} aria-hidden="true" />,
        },
        { value: "light", label: t("light"), icon: <Sun className={icon} aria-hidden="true" /> },
        { value: "dark", label: t("dark"), icon: <Moon className={icon} aria-hidden="true" /> },
      ]}
    />
  );
}
