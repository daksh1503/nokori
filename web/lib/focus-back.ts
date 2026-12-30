/**
 * Gives the focus back when a sheet closes: to what opened it or, when that is
 * gone from the page (as the slip of a removed shift), to the title of the screen.
 */
export function focusBack(from: HTMLElement | null): void {
  if (from?.isConnected && from !== document.body) {
    from.focus();
    return;
  }
  const title = document.querySelector<HTMLElement>("h1");
  if (!title) return;
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
}
