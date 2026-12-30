/** Puts focus on `el`, making a heading focusable for as long as it holds it. */
export function land(el: Element | null | undefined): boolean {
  if (!(el instanceof HTMLElement) || !el.isConnected || el === document.body) return false;
  if (el.checkVisibility && !el.checkVisibility()) return false;
  el.focus({ preventScroll: true });
  if (document.activeElement === el) return true;
  if (!/^(H[1-6]|MAIN)$/.test(el.tagName)) return false;
  // A place to carry on from, not a control: no tab stop and no ring.
  el.tabIndex = -1;
  el.style.outline = "none";
  el.addEventListener(
    "blur",
    () => {
      el.removeAttribute("tabindex");
      el.style.outline = "";
    },
    { once: true },
  );
  el.focus({ preventScroll: true });
  return document.activeElement === el;
}

/** The page's title, or its content if there is none. */
export const landOnPage = () =>
  land(document.querySelector("main h1") ?? document.querySelector("h1")) ||
  land(document.querySelector("main"));
