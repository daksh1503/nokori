import type { ReactNode } from "react";

import type { Status } from "@/lib/api";
import { angleAt, arcLength, arcPath, bufferFraction, fillFraction, polar } from "@/lib/gauge";

const statusColor: Record<Status, string> = {
  ok: "var(--accent)",
  caution: "var(--caution-mark)",
  over: "var(--over)",
};

/**
 * The big circular gauge: hours used against the binding cap, with a tick
 * where the safety buffer begins. The centre shows the hours left. The svg is
 * decorative; the caller gives the same information in text (label).
 */
export function Gauge({
  usedMinutes,
  capMinutes,
  bufferMinutes,
  status,
  children,
  label,
  size = 260,
}: {
  usedMinutes: number;
  capMinutes: number;
  bufferMinutes: number;
  status: Status;
  children: ReactNode;
  label: string;
  size?: number;
}) {
  const c = 100;
  const r = 82;
  const len = arcLength(r);
  const fill = fillFraction(usedMinutes, capMinutes);
  const tick = angleAt(bufferFraction(capMinutes, bufferMinutes));
  const inner = polar(c, c, r - 10, tick);
  const outer = polar(c, c, r + 10, tick);
  const color = statusColor[status];

  return (
    <div
      className="relative mx-auto aspect-square w-full"
      style={{ maxWidth: size }}
      role="img"
      aria-label={label}
    >
      <svg viewBox="0 0 200 200" className="size-full -rotate-0" aria-hidden="true">
        <path
          d={arcPath(c, c, r)}
          fill="none"
          stroke="var(--surface)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* The buffer zone, shaded on the track. */}
        <path
          d={arcPath(c, c, r)}
          fill="none"
          stroke="var(--highlight)"
          strokeOpacity="0.9"
          strokeWidth="12"
          strokeDasharray={`0 ${(len * (tick - 135)) / 270} ${len} 0`}
        />
        {fill > 0 ? (
          <path
            d={arcPath(c, c, r)}
            fill="none"
            stroke={color}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={`${len * fill} ${len}`}
            className="transition-[stroke-dasharray] duration-700 ease-out"
          />
        ) : null}
        <line
          x1={inner.x}
          y1={inner.y}
          x2={outer.x}
          y2={outer.y}
          stroke="var(--foreground)"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}
