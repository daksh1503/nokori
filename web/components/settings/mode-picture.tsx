import { useTranslations } from "next-intl";

import type { LimitMode } from "@/lib/api";
import { pct } from "@/lib/track";

/**
 * A week that crosses into a vacation: three class days, then four vacation
 * days, as strips of sky with example shifts (minutes from midnight).
 */
const WEEK: { vacation: boolean; shift?: [number, number] }[] = [
  { vacation: false, shift: [1020, 1320] },
  { vacation: false, shift: [1080, 1320] },
  { vacation: false, shift: [960, 1260] },
  { vacation: true, shift: [600, 960] },
  { vacation: true },
  { vacation: true, shift: [540, 840] },
  { vacation: true, shift: [780, 1200] },
];

const CLASS = "var(--deck-ok)";
const TOTAL = "#c3d2ff";

/** A bracket under the days it covers, holding what they may add up to. */
function Bracket({
  days,
  color,
  cap,
  children,
}: {
  days: number;
  color: string;
  /** Shown large, with the words under it. */
  cap?: string;
  children: string;
}) {
  return (
    <span className="block" style={{ width: `${(days / WEEK.length) * 100}%`, color }}>
      <span className="mx-[3px] block h-1.5 rounded-b-md border-x-2 border-b-2 border-current" />
      {cap ? (
        <span className="mt-1.5 block text-center text-2xl leading-7 font-extrabold tracking-tight">
          {cap}
        </span>
      ) : null}
      <span
        className={`block truncate text-center text-[13px] leading-4 font-bold ${cap ? "" : "mt-1.5"}`}
      >
        {children}
      </span>
    </span>
  );
}

/**
 * What each mode counts, drawn (SPEC §2.1). Safe: every day of a mixed week
 * goes into one total. Standard: class days have their own total, and the
 * whole week a larger one. The caps are the API's.
 */
export function ModePicture({
  mode,
  classCap,
  totalCap,
}: {
  mode: LimitMode;
  classCap: string;
  totalCap: string;
}) {
  const t = useTranslations("Settings");
  const safe = mode === "safe";
  return (
    <span
      aria-hidden="true"
      className="block bg-[linear-gradient(to_bottom,var(--pane-top),var(--pane-mid)_60%,var(--pane-low))] px-4 pt-3.5 pb-4 text-white sm:px-5"
    >
      <span className="grid grid-cols-7 text-xs text-deck-muted">
        <span className="col-span-3 px-[3px]">{t("pictureClass")}</span>
        <span className="col-span-4 px-[3px]">{t("pictureVacation")}</span>
      </span>
      <span className="mt-2 grid h-24 grid-cols-7">
        {WEEK.map((d, i) => {
          const color = safe || !d.vacation ? CLASS : TOTAL;
          return (
            <span
              key={i}
              className="relative mx-[3px] overflow-hidden rounded-lg"
              style={{ background: "var(--strip-y)" }}
            >
              {d.vacation ? <span className="hatch-sky absolute inset-0" /> : null}
              {d.shift ? (
                <span
                  className="absolute inset-x-1 rounded-[5px]"
                  style={{
                    top: pct(d.shift[0]),
                    height: pct(d.shift[1] - d.shift[0]),
                    background: color,
                    boxShadow: `0 0 14px ${color}`,
                  }}
                />
              ) : null}
            </span>
          );
        })}
      </span>
      {/* Both pictures keep two rows of brackets, so the cards line up. */}
      <span className="mt-1.5 flex h-[62px] flex-col gap-1.5">
        {safe ? (
          <Bracket days={7} color={CLASS} cap={classCap}>
            {t("pictureAll")}
          </Bracket>
        ) : (
          <>
            <Bracket days={3} color={CLASS}>
              {t("pictureClassCap", { cap: classCap })}
            </Bracket>
            <Bracket days={7} color={TOTAL}>
              {t("pictureTotalCap", { cap: totalCap })}
            </Bracket>
          </>
        )}
      </span>
    </span>
  );
}
