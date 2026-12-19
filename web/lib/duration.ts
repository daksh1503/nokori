/** Splits minutes into hours and minutes for "3h 30m" style labels (sign dropped). */
export function splitMinutes(minutes: number): { h: number; m: number } {
  const abs = Math.abs(Math.round(minutes));
  return { h: Math.floor(abs / 60), m: abs % 60 };
}
