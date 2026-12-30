/**
 * How far down the messages stand, in CSS pixels. With a low edge to stand on
 * they end there; when that would put them outside the window, they stand at the top.
 */
export function toastsTop(
  low: { bottom: number } | undefined,
  height: number,
  windowHeight: number,
): number {
  if (!low) return 0;
  const top = Math.round(low.bottom - height);
  return top >= 0 && low.bottom <= windowHeight ? top : 0;
}
