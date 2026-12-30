"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";

import { useUser } from "@/components/app-shell";
import { useThemeChoice } from "@/components/theme-switch";
import { useClock } from "@/lib/clock";
import { skyGradient } from "@/lib/sky";
import type { Theme, ThemeChoice } from "@/lib/theme";

import { Section } from "./section";

/** The page's own colours in each theme (.app in globals.css), for the previews. */
const PAPER: Record<Theme, { page: string; card: string; line: string; rail: string }> = {
  light: { page: "#f1f5ff", card: "#ffffff", line: "#d3ddf8", rail: "#ffffff" },
  dark: { page: "#070b16", card: "#0e1425", line: "#2b375a", rail: "#080d1f" },
};

/** Three days of shifts: left and width in percent, and the job's colour. */
const DAYS = [
  [58, 26, "#0F766E"],
  [30, 34, "#C2410C"],
  [66, 22, "#0F766E"],
] as const;

/** Nokori, very small: the rail, the sky as it is now, and a few days. */
function Preview({ theme, minute }: { theme: Theme; minute: number }) {
  const c = PAPER[theme];
  return (
    <span className="absolute inset-0 flex" style={{ background: c.page }}>
      <span className="w-[9%]" style={{ background: c.rail }} />
      <span className="relative flex-1">
        <span
          className="absolute inset-x-0 top-0 h-1/2"
          style={{ background: skyGradient(minute, theme) }}
        >
          {/* The LED number, as dots. */}
          <span className="absolute top-[24%] left-[8%] h-[34%] w-[36%] bg-[radial-gradient(circle,var(--deck-ok)_1.6px,transparent_1.9px)] bg-size-[5px_5px]" />
          <span className="absolute top-[26%] right-[8%] h-[14%] w-[22%] rounded-full bg-white/35" />
        </span>
        <span
          className="absolute inset-x-0 top-[43%] bottom-0 flex flex-col justify-center gap-[9%] rounded-t-lg px-[8%]"
          style={{ background: c.page }}
        >
          {DAYS.map(([left, width, color], i) => (
            <span
              key={i}
              className="relative h-[17%] rounded-full"
              style={{ background: c.card, boxShadow: `inset 0 0 0 1px ${c.line}` }}
            >
              <span
                className="absolute inset-y-0 rounded-full"
                style={{ left: `${left}%`, width: `${width}%`, background: color }}
              />
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

/** Light, dark or match the device (SPEC §9.1); saved on this device only. */
export function DeviceSection({ title }: { title: string }) {
  const t = useTranslations("Settings");
  const tt = useTranslations("Theme");
  const [choice, setChoice] = useThemeChoice();
  const { minute } = useClock(useUser().timezone);
  const options: { value: ThemeChoice; label: string }[] = [
    { value: "system", label: tt("system") },
    { value: "light", label: tt("light") },
    { value: "dark", label: tt("dark") },
  ];
  return (
    <Section id="appearance" title={title} sub={t("themeHint")}>
      <fieldset>
        <legend className="sr-only">{tt("label")}</legend>
        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          {options.map((o) => {
            const checked = choice === o.value;
            return (
              <label key={o.value} className="group min-w-0 cursor-pointer">
                <input
                  type="radio"
                  name="settings-theme"
                  value={o.value}
                  checked={checked}
                  onChange={() => setChoice(o.value)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="relative block aspect-[4/3] overflow-hidden rounded-2xl shadow-card peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-accent sm:aspect-[16/10]"
                >
                  <Preview theme={o.value === "dark" ? "dark" : "light"} minute={minute} />
                  {o.value === "system" ? (
                    <span
                      className="absolute inset-0"
                      style={{ clipPath: "polygon(62% 0, 100% 0, 100% 100%, 38% 100%)" }}
                    >
                      <Preview theme="dark" minute={minute} />
                    </span>
                  ) : null}
                  <span
                    className={`absolute inset-0 rounded-2xl border transition-[border-color] duration-150 ${checked ? "border-3 border-accent" : "border-foreground/15 group-hover:border-foreground/40"}`}
                  />
                  <span
                    className={`absolute right-2 bottom-2 grid size-6 place-items-center rounded-full bg-accent text-accent-foreground transition-[opacity,transform] duration-200 ease-(--ease-out) sm:right-3 sm:bottom-3 sm:size-7 ${checked ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}
                  >
                    <Check className="size-4" strokeWidth={3} />
                  </span>
                </span>
                <span className="mt-2.5 flex min-h-8 items-start px-0.5 text-sm font-semibold text-muted group-has-checked:text-foreground sm:text-base">
                  {o.label}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </Section>
  );
}
