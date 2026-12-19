"use client";

import { useTranslations } from "next-intl";
import type { CSSProperties } from "react";

import { Link } from "@/i18n/navigation";
import type { OutlookDay, Status } from "@/lib/api";
import { trainStop } from "@/lib/dial";
import { useFormat } from "@/lib/format";
import { stationMeter } from "@/lib/line";

/*
 * The signal box (SPEC §9.2): the next 4 weeks as railway signals on one
 * track. Each signal is the tightest 7 days of its week (lib/line.ts
 * `stations`), lit by the status the rules engine gave it: red at the top
 * (over the limit), amber in the middle (inside the buffer), green at the
 * bottom (clear). The lamp's position and the word under it say the same as
 * its colour. The track starts at a "Today" platform and ends at a buffer
 * stop; a small train runs in and stops before the first red signal, its
 * headlight on it, or at the buffer stop when every signal is clear.
 */

const LAMPS: { status: Status; color: string }[] = [
  { status: "over", color: "var(--board-over)" },
  { status: "caution", color: "var(--board-caution)" },
  { status: "ok", color: "var(--board-fill)" },
];

const WORD = { ok: "signalOk", caution: "signalCaution", over: "signalOver" } as const;
const WORD_TONE = {
  ok: "text-board-fill",
  caution: "text-board-caution",
  over: "text-board-over",
} as const;

/** Rails and sleepers, drawn with gradients. */
const RAIL =
  "linear-gradient(#4a5158,#4a5158) 0 1px/100% 2px no-repeat, linear-gradient(#4a5158,#4a5158) 0 calc(100% - 1px)/100% 2px no-repeat, repeating-linear-gradient(90deg, #2c3237 0 5px, transparent 5px 13px)";

function Lamp({
  color,
  lit,
  delay,
  animate,
}: {
  color: string;
  lit: boolean;
  delay: number;
  animate: boolean;
}) {
  return (
    <span
      className="relative block size-(--lamp) rounded-full"
      style={{
        background: `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${color} 13%, #101214) 0%, #08090a 75%)`,
        boxShadow: "inset 0 2px 5px rgb(0 0 0 / 0.85)",
      }}
    >
      {/* The visor over each lamp. */}
      <span className="absolute -inset-[3px] rounded-full border-[3px] border-transparent border-t-[#262b31]" />
      {lit ? (
        <span
          className={`absolute inset-0 rounded-full transition-[box-shadow] duration-300 group-hover:shadow-[0_0_8px_1px_var(--glow),0_0_22px_4px_var(--glow-soft)] ${
            animate ? "animate-[lamp-on_700ms_ease-out_both]" : ""
          }`}
          style={
            {
              "--glow": `color-mix(in srgb, ${color} 40%, transparent)`,
              "--glow-soft": `color-mix(in srgb, ${color} 14%, transparent)`,
              animationDelay: `${delay}ms`,
              // Soft and matte: no white hot spot, colour toned towards the
              // board, and a small halo, so the lamps read clearly without glare.
              background: `radial-gradient(circle at 38% 34%, color-mix(in srgb, ${color} 70%, #fff) 0%, color-mix(in srgb, ${color} 82%, #1a1d20) 55%, color-mix(in srgb, ${color} 55%, #000) 100%)`,
              boxShadow: `0 0 6px var(--glow), 0 0 16px 2px var(--glow-soft)`,
            } as CSSProperties
          }
        />
      ) : null}
    </span>
  );
}

function Train({ beam }: { beam: boolean }) {
  return (
    <svg
      viewBox="0 0 60 22"
      width="60"
      height="22"
      overflow="visible"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="beam" x1="0" x2="1">
          <stop offset="0" stopColor="#fff1b8" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff1b8" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Headlight beam reaching towards the red signal. */}
      {beam ? <path d="M58 13 L104 5 L104 22 Z" fill="url(#beam)" /> : null}
      <rect x="0" y="3" width="27" height="14" rx="3.5" fill="#f2f4f5" />
      <path d="M29.5 6.5 Q29.5 3 33 3 H48 Q58.5 3 60 13 V17 H29.5 Z" fill="#f2f4f5" />
      <rect x="0" y="11.5" width="27" height="2.6" fill="var(--board-fill)" />
      <rect x="29.5" y="11.5" width="30.2" height="2.6" fill="var(--board-fill)" />
      {[3.5, 10.5, 17.5].map((x) => (
        <rect key={x} x={x} y="5.5" width="5" height="4" rx="1" fill="#1d2329" />
      ))}
      {[33, 40].map((x) => (
        <rect key={x} x={x} y="5.5" width="5" height="4" rx="1" fill="#1d2329" />
      ))}
      <path d="M48 5.5 H51 Q55.5 6 56.6 9.5 H48 Z" fill="#1d2329" />
      <circle cx="57.8" cy="14.6" r="1.4" fill="#fff6cf" />
      {[5, 22, 35, 52].map((x) => (
        <circle key={x} cx={x} cy="18.6" r="2.3" fill="#0a0b0d" />
      ))}
    </svg>
  );
}

export function SignalBox({ stations, animate }: { stations: OutlookDay[]; animate: boolean }) {
  const t = useTranslations("Dashboard");
  const f = useFormat();
  const n = stations.length;
  const stop = trainStop(stations);
  // Stop just before the red signal's post, or at the buffer stop.
  const left =
    stop === null
      ? "calc(100% - var(--train-w) - 13px)"
      : `calc(var(--lead) + (100% - 2 * var(--lead)) * ${(stop + 0.5) / n} - var(--train-w) - 10px)`;

  return (
    <div className="relative flex [--housing:calc(3*var(--lamp)+2*7px+2*9px+2px)] [--lamp:26px] [--lead:34px] [--rail-top:calc(8px+var(--housing)+18px)] [--train-w:60px] sm:[--lamp:30px] sm:[--lead:52px]">
      <Lead edge="start" />
      <ol className="grid flex-1" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {stations.map((d, i) => {
          const m = stationMeter(d);
          const daily = m.rule === "vacation_daily_cap" && m.date;
          const range = f.range(d.windowStart, d.date);
          const note =
            m.status === "over"
              ? daily
                ? t("dailyOver", {
                    date: f.date(m.date!, "weekday"),
                    cap: f.duration(m.capMinutes),
                    time: f.duration(-m.remainingMinutes),
                  })
                : t("lineOver", { time: f.duration(-m.remainingMinutes) })
              : m.status === "caution"
                ? m.remainingMinutes === 0
                  ? t("lineAtLimit")
                  : t("fixCaution", { time: f.duration(m.remainingMinutes) })
                : t("lineSpare", { time: f.duration(m.remainingMinutes) });
          return (
            <li key={d.date} className="min-w-0">
              <Link
                href={{
                  pathname: "/calendar",
                  query: { date: m.date ?? d.windowStart, fix: d.date },
                }}
                aria-label={`${range}: ${t("dayUsed", { used: f.duration(m.usedMinutes), cap: f.duration(m.capMinutes) })}. ${note}`}
                className="group flex flex-col items-center rounded-2xl px-1 pt-2 pb-2.5 transition-[background-color,transform] duration-150 ease-out hover:bg-white/[0.04] active:scale-[0.97]"
              >
                <span
                  aria-hidden="true"
                  className="flex flex-col items-center gap-[7px] rounded-[18px] border border-white/[0.07] bg-[#060708] px-[7px] py-[9px] shadow-[inset_0_1px_0_rgb(255_255_255/0.05),0_12px_24px_-10px_rgb(0_0_0/0.9)]"
                >
                  {LAMPS.map((l, j) => (
                    <Lamp
                      key={l.status}
                      color={l.color}
                      lit={l.status === m.status}
                      delay={250 + i * 160 + j * 40}
                      animate={animate}
                    />
                  ))}
                </span>
                <span
                  aria-hidden="true"
                  className="h-[18px] w-[6px] bg-[linear-gradient(90deg,#363c42,#16191c)]"
                />
                <span
                  aria-hidden="true"
                  className="-mx-1 h-[10px] w-[calc(100%+0.5rem)]"
                  style={{ background: RAIL }}
                />
                <span
                  aria-hidden="true"
                  className="mt-2.5 flex min-h-[2lh] items-start justify-center px-0.5 text-center text-xs leading-snug text-balance text-board-muted sm:min-h-0"
                >
                  {daily ? f.date(m.date!, "weekday") : f.rangeShort(d.windowStart, d.date)}
                </span>
                <span
                  aria-hidden="true"
                  className="mt-0.5 text-[15px] leading-tight font-extrabold tabular-nums sm:text-lg"
                >
                  {f.duration(m.usedMinutes)}
                </span>
                <span aria-hidden="true" className={`text-xs font-semibold ${WORD_TONE[m.status]}`}>
                  {t(WORD[m.status])}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <Lead edge="end" />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute z-10 ${animate ? "animate-[train-in_1900ms_cubic-bezier(0.16,1,0.3,1)_700ms_both]" : ""}`}
        style={{ left, top: "calc(var(--rail-top) - 21px)" }}
      >
        <Train beam={stop !== null} />
      </span>
    </div>
  );
}

/**
 * Track before the first signal and after the last. The start is today's
 * platform, where the train sets off; the end is a buffer stop.
 */
function Lead({ edge }: { edge: "start" | "end" }) {
  const t = useTranslations("Dashboard");
  return (
    <span aria-hidden="true" className="relative w-(--lead) shrink-0 pt-(--rail-top)">
      <span className="block h-[10px]" style={{ background: RAIL }} />
      {edge === "start" ? (
        <>
          {/* The platform edge, level with the rail. */}
          <span className="absolute top-[calc(var(--rail-top)-5px)] left-0 h-[5px] w-[calc(100%-6px)] rounded-t-[2px] bg-[#3a4046]" />
          <span className="mt-2.5 block text-[11px] leading-snug font-semibold whitespace-nowrap text-board-ink">
            {t("trackToday")}
          </span>
        </>
      ) : (
        <svg
          viewBox="0 0 16 26"
          width="16"
          height="26"
          className="absolute top-[calc(var(--rail-top)-18px)] right-0"
          focusable="false"
        >
          {/* Buffer stop: a post with a beam across the track. */}
          <rect x="10" y="3" width="4" height="23" rx="1" fill="#4a5158" />
          <rect x="0" y="6" width="16" height="7" rx="2" fill="#7a828a" />
          <rect x="0" y="6" width="5" height="7" rx="1.5" fill="var(--board-over)" opacity="0.8" />
        </svg>
      )}
    </span>
  );
}
