/**
 * Geometry for the dashboard gauge: a 270° arc open at the bottom. Pure
 * functions so they can be tested. The numbers they draw (used, cap, buffer)
 * all come from the API's rules engine.
 */

export const GAUGE_SWEEP = 270;
/** The arc starts at 135° (bottom left), measured clockwise from 3 o'clock. */
export const GAUGE_START = 135;

export function clamp01(x: number): number {
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
}

/** How much of the arc is filled: used / cap, clamped to 0..1. */
export function fillFraction(usedMinutes: number, capMinutes: number): number {
  return capMinutes > 0 ? clamp01(usedMinutes / capMinutes) : 0;
}

/** Where the safety buffer starts on the arc: (cap − buffer) / cap. */
export function bufferFraction(capMinutes: number, bufferMinutes: number): number {
  return capMinutes > 0 ? clamp01((capMinutes - bufferMinutes) / capMinutes) : 1;
}

export function polar(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

/** An SVG path for the whole 270° track. */
export function arcPath(cx: number, cy: number, r: number): string {
  const a = polar(cx, cy, r, GAUGE_START);
  const b = polar(cx, cy, r, GAUGE_START + GAUGE_SWEEP);
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 1 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

/** Length of the 270° arc, for stroke-dasharray. */
export function arcLength(r: number): number {
  return (2 * Math.PI * r * GAUGE_SWEEP) / 360;
}

/** The angle (degrees) of a fraction along the arc. */
export function angleAt(fraction: number): number {
  return GAUGE_START + GAUGE_SWEEP * clamp01(fraction);
}
