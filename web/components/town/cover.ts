/*
 * A picture under a sheet that fills the window is seen by nobody. Sheets are
 * put straight into <body> (Radix portals), so looking there is enough.
 */

/** So long the town moves on behind a sheet that comes: until it has risen. */
const RISING_MS = 400;
/** A sheet on a phone leaves a little of the town free at the top. */
const NEARLY_ALL = 0.9;

/** Does a sheet of this size hide the whole window? */
export const hidesWindow = (
  sheet: { width: number; height: number },
  window: { width: number; height: number },
): boolean => sheet.width >= window.width && sheet.height >= window.height * NEARLY_ALL;

const isHidden = (sheet: HTMLElement | null) =>
  sheet !== null &&
  hidesWindow(
    { width: sheet.offsetWidth, height: sheet.offsetHeight },
    { width: document.documentElement.clientWidth, height: window.innerHeight },
  );

/**
 * Tells when a sheet covers the whole picture, and at once when it is free
 * again. A picture that stands in a sheet itself is never covered.
 */
export function watchCover(
  canvas: HTMLElement,
  tell: (covered: boolean) => void,
): (() => void) | undefined {
  if (typeof ResizeObserver === "undefined" || canvas.closest("[data-sheet]")) return undefined;
  let timer: number | undefined;
  let watched: HTMLElement | null = null;
  const look = () => {
    window.clearTimeout(timer);
    const sheet = document.querySelector<HTMLElement>("[data-sheet]");
    if (sheet !== watched) {
      sizes.disconnect();
      if (sheet) sizes.observe(sheet);
      watched = sheet;
    }
    if (isHidden(sheet)) timer = window.setTimeout(() => tell(true), RISING_MS);
    else tell(false);
  };
  const sizes = new ResizeObserver(look);
  const sheets = new MutationObserver(look);
  sheets.observe(document.body, { childList: true });
  look();
  return () => {
    window.clearTimeout(timer);
    sheets.disconnect();
    sizes.disconnect();
  };
}
