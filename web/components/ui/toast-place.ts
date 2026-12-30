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

/**
 * Where in the page the messages are. An open sheet keeps the keyboard inside it,
 * so the messages, with their "Undo", move into the sheet on top. The one element
 * that holds them moves as it is: nothing in it begins again.
 */
export class ToastHome {
  /** Holds the messages. */
  readonly box = document.createElement("div");
  private readonly outlets: HTMLElement[] = [];

  constructor(private readonly home: HTMLElement) {
    this.settle();
  }

  /** A sheet that opens. Returns what to do when it goes. */
  add(outlet: HTMLElement): () => void {
    this.outlets.push(outlet);
    this.settle();
    return () => {
      this.outlets.splice(this.outlets.indexOf(outlet), 1);
      this.settle();
    };
  }

  private settle(): void {
    const place = this.outlets.at(-1) ?? this.home;
    if (this.box.parentElement === place) return;
    place.append(this.box);
    // a message that moves does not rise from the bottom once more
    for (const rise of this.box.getAnimations?.({ subtree: true }) ?? []) rise.finish();
  }
}
