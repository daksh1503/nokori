"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { useFormat } from "@/lib/format";

/** The slider covers buffers up to 4 hours; longer ones can be typed. */
const SLIDER_MAX = 240;
const STEP = 5;
/** Half the handle, so its middle sits exactly on the value. */
const HANDLE = 14;

/**
 * How early to warn (SPEC §2.1). The slider is the last stretch before a
 * limit, drawn to scale: the limit is the right edge, the handle is where the
 * warning begins, and the amber part between them is the buffer.
 */
export function BufferControl({
  value,
  min,
  onSave,
}: {
  /** The saved buffer, in minutes. */
  value: number;
  /** The smallest buffer the API accepts. */
  min: number;
  onSave: (minutes: number) => void;
}) {
  const t = useTranslations("Settings");
  const f = useFormat();
  const [draft, setDraft] = useState(value);
  const [text, setText] = useState(String(value));
  const [problem, setProblem] = useState<string>();

  // Follow the saved value when it changes here or is put back after an error.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
    setText(String(value));
  }

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dragging = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);

  const commit = (minutes: number) => {
    clearTimeout(timer.current);
    if (minutes !== value) onSave(minutes);
  };

  const slide = (minutes: number) => {
    setProblem(undefined);
    setDraft(minutes);
    setText(String(minutes));
    clearTimeout(timer.current);
    // Dragging saves on release; arrow keys save once they pause.
    if (!dragging.current) timer.current = setTimeout(() => commit(minutes), 600);
  };

  const commitText = () => {
    const minutes = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
    if (Number.isNaN(minutes) || minutes < min) {
      setProblem(t(Number.isNaN(minutes) ? "bufferNotNumber" : "bufferTooSmall", { min }));
      setDraft(value);
      setText(String(value));
      return;
    }
    setProblem(undefined);
    setDraft(minutes);
    setText(String(minutes));
    commit(minutes);
  };

  const max = Math.max(SLIDER_MAX, value);
  const at = `${(Math.min(draft, max) / max) * 100}%`;
  const left = f.duration(draft);

  return (
    <div className="rounded-3xl bg-card p-5 shadow-card sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 flex-1 basis-64">
          <h3 id="buffer-title" className="text-lg font-bold">
            {t("bufferLabel")}
          </h3>
          <p
            id="buffer-hint"
            role={problem ? "alert" : undefined}
            className={`mt-0.5 max-w-[52ch] text-pretty ${problem ? "font-medium text-over" : "text-muted"}`}
          >
            {problem ?? t("bufferHint", { min })}
          </p>
        </div>
        <label className="flex items-center gap-2.5 text-muted">
          <span className="sr-only">{t("bufferExact")}</span>
          <input
            id="limits-buffer"
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            value={text}
            aria-invalid={problem ? true : undefined}
            aria-describedby="buffer-hint"
            onChange={(e) => {
              setProblem(undefined);
              setText(e.target.value);
            }}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitText();
              if (e.key === "Escape") {
                setProblem(undefined);
                setText(String(value));
              }
            }}
            className="min-h-12 w-20 rounded-xl border border-field bg-background text-center text-xl font-bold text-foreground tabular-nums focus:border-accent aria-[invalid=true]:border-over"
          />
          <span aria-hidden="true">{t("minutesUnit")}</span>
        </label>
      </div>

      {/* Where the warning begins, in words, held over the handle. */}
      <div aria-hidden="true" className="relative mt-6 h-7">
        <span
          className="absolute bottom-1.5 w-40 text-center text-sm font-bold whitespace-nowrap tabular-nums"
          style={{ right: `clamp(0px, calc(${at} - 5rem), calc(100% - 10rem))` }}
        >
          {t("bufferBefore", { time: left })}
        </span>
      </div>
      <div className="relative h-20 rounded-2xl outline-offset-4 outline-accent has-focus-visible:outline-3">
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden rounded-2xl bg-accent-soft"
        >
          {/* A tick every half hour before the limit. */}
          <span
            className="absolute inset-0 opacity-60"
            style={{
              background: `repeating-linear-gradient(to left, transparent 0 calc(${(30 / max) * 100}% - 1px), var(--accent) calc(${(30 / max) * 100}% - 1px) ${(30 / max) * 100}%)`,
              maskImage: "linear-gradient(to top, #000 14px, transparent 14px)",
            }}
          />
          <span className="absolute inset-y-0 left-4 flex items-center font-bold text-accent-strong sm:left-6">
            {t("bufferClear")}
          </span>
          <span
            className="@container absolute inset-y-0 right-0 bg-caution-soft"
            style={{ width: at }}
          >
            {/* Warmer the closer it gets. */}
            <span className="absolute inset-0 bg-linear-to-r from-transparent to-caution-mark/55" />
            <span className="absolute inset-y-0 left-7 hidden items-center font-bold whitespace-nowrap @[104px]:flex">
              <span className="@[176px]:hidden">{t("bufferWarnsShort")}</span>
              <span className="hidden @[176px]:inline">{t("bufferWarns")}</span>
            </span>
          </span>
          <span className="absolute inset-y-0 right-0 w-1.5 bg-over" />
        </div>
        <input
          type="range"
          dir="rtl"
          min={min}
          max={max}
          // Off the 5-minute marks (a typed 47), move by minutes until back on one.
          step={(draft - min) % STEP ? 1 : STEP}
          value={Math.min(draft, max)}
          aria-labelledby="buffer-title"
          aria-valuetext={left}
          onPointerDown={() => {
            dragging.current = true;
          }}
          onPointerUp={() => {
            dragging.current = false;
            commit(draft);
          }}
          onPointerCancel={() => {
            dragging.current = false;
            commit(draft);
          }}
          onChange={(e) => slide(Number(e.target.value))}
          onBlur={() => commit(draft)}
          className="absolute inset-y-0 h-full cursor-grab touch-pan-y appearance-none rounded-2xl bg-transparent outline-none! active:cursor-grabbing [&::-moz-range-thumb]:h-24 [&::-moz-range-thumb]:w-7 [&::-moz-range-thumb]:rounded-xl [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-foreground [&::-webkit-slider-thumb]:h-24 [&::-webkit-slider-thumb]:w-7 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-xl [&::-webkit-slider-thumb]:border-10 [&::-webkit-slider-thumb]:border-foreground [&::-webkit-slider-thumb]:bg-card [&::-webkit-slider-thumb]:shadow-[0_6px_18px_rgb(8_12_32/0.35)]"
          style={{
            left: `-${HANDLE}px`,
            right: `calc(${(min / max) * 100}% - ${HANDLE}px)`,
            width: `calc(${100 - (min / max) * 100}% + ${HANDLE * 2}px)`,
          }}
        />
      </div>
      <div
        aria-hidden="true"
        className="mt-4 flex justify-between gap-4 text-sm font-medium text-muted"
      >
        <span>{t("bufferAxis")}</span>
        <span className="text-over">{t("bufferLimit")}</span>
      </div>
    </div>
  );
}
