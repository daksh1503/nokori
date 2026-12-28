/** The id of the one hidden live region, rendered by components/providers.tsx. */
export const ANNOUNCER_ID = "announcer";

/** Says a short text to screen readers without showing it. */
export function announce(text: string): void {
  const region = document.getElementById(ANNOUNCER_ID);
  if (region) region.textContent = text;
}
