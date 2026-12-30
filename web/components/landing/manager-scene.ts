import { shopPlace, ShopScene, type ShopMood } from "@/components/check/check-scene";
import type { Pic } from "@/lib/pixel/px";
import { cutLetters, LETTER_SHADES } from "@/lib/pixel/things";

import type { SceneModule } from "./use-lazy-scene";

/*
 * The real shop of "Can I take this shift?" (components/check), so that the
 * landing page shows the same answers as the app.
 */

export type ManagerView = {
  mood: Extract<ShopMood, "yes" | "no" | "risky">;
  /** Where the text box begins, in dots. */
  box: { left: number; top: number };
};

/** The word of the answer in hand-cut letters; null when a letter is not cut yet. */
export function cutWord(word: string, mood: ManagerView["mood"]): (() => Pic) | null {
  const letters = cutLetters(word, LETTER_SHADES[mood]);
  return letters && (() => letters);
}

export const makePainter: SceneModule<ManagerView>["makePainter"] = (stage) => {
  const shop = new ShopScene(stage);
  return (frame, grid, { mood, box }) => {
    shop.show(mood);
    shop.draw(frame, shopPlace(grid, box), mood);
  };
};
