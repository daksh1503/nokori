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

const title = () => document.querySelector("main h1") ?? document.querySelector("h1");

/** The page's title, or its content if there is none. */
export const landOnPage = () => land(title()) || land(document.querySelector("main"));

/**
 * The title of a page that was just opened. Its code may still be on the way:
 * then the content holds the focus until the title is there, unless the person
 * has moved on by then. Returns how to stop waiting.
 */
export function landOnNewPage(): () => void {
  const main = document.querySelector("main");
  if (land(title()) || !main) return () => {};
  land(main);
  const waiting = new MutationObserver(() => {
    const at = document.activeElement;
    if ((at && at !== main && at !== document.body) || land(title())) waiting.disconnect();
  });
  // React shows a finished page by adding it or by taking its display:none away.
  waiting.observe(main, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "hidden"],
  });
  return () => waiting.disconnect();
}
