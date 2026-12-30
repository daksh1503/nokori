import { glow, pct } from "@/lib/track";

/** An example evening shift, in minutes from midnight. */
const FROM = 1020;
const TO = 1320;

/**
 * A job's colour as it looks in Nokori: a shift in a day of sky. On the deep
 * sky it glows; on a page strip it is the plain colour, as in the calendar.
 */
export function JobLight({
  color,
  off = false,
  tone = "sky",
  className = "",
}: {
  color: string;
  /** An archived job: its light is out. */
  off?: boolean;
  tone?: "sky" | "page";
  className?: string;
}) {
  if (tone === "page")
    return (
      <span
        aria-hidden="true"
        className={`relative block shrink-0 overflow-hidden rounded-2xl bg-[linear-gradient(to_bottom,var(--day-stops))] ${className}`}
      >
        <span
          className="absolute inset-x-1.5 top-[38%] bottom-2 rounded-lg"
          style={{ background: color }}
        />
      </span>
    );
  return (
    <span
      aria-hidden="true"
      className={`relative block shrink-0 overflow-hidden rounded-2xl bg-[linear-gradient(to_bottom,var(--pane-top),var(--pane-mid))] ${className}`}
    >
      <span className="absolute inset-0" style={{ background: "var(--strip-y)" }} />
      <span
        className="absolute inset-x-1.5 rounded-lg"
        style={{
          top: pct(FROM),
          height: pct(TO - FROM),
          background: off ? "transparent" : glow(color),
          boxShadow: off ? `inset 0 0 0 2px ${glow(color)}` : `0 0 16px ${glow(color)}`,
        }}
      />
    </span>
  );
}
