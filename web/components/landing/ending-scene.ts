import { landingRoadPic } from "@/lib/pixel/extra";
import { css, Pic, stamp } from "@/lib/pixel/px";
import { catSprites, treeSprites } from "@/lib/pixel/sprites";
import { Hero } from "@/lib/pixel/stage";
import { drawFarTown } from "@/lib/pixel/far";
import { farTownPic, drinksMachine, plantPot, skyPic, streetLamp } from "@/lib/pixel/town";

import type { SceneModule } from "./use-lazy-scene";

/** The end of the street: a drinks machine, a lamp, a rice ball, the cat. Time off. */
export type EndingView = {
  /** The kerb, in dots from the top. */
  ground: number;
};

const CORNER_WIDTH = 112;
const CORNER_HEIGHT = 110;

/** Everything that stands still on the pavement. On phones the title is where the lamp would be. */
function cornerPic(hasLamp: boolean): Pic {
  const p = new Pic(CORNER_WIDTH, CORNER_HEIGHT);
  if (hasLamp) streetLamp(p, 22, CORNER_HEIGHT);
  drinksMachine(p, 34, CORNER_HEIGHT);
  plantPot(p, 60, CORNER_HEIGHT);
  return p;
}

export const makePainter: SceneModule<EndingView>["makePainter"] = (stage) => {
  const hero = new Hero(stage);
  return (frame, { width, height, wide }, { ground }) => {
    const { g, night, time, still } = frame;
    const size = `${width}x${height}|${ground}`;
    g.drawImage(
      stage.layer(`sky${size}`, () => skyPic(width, height, ground + 10)),
      0,
      0,
    );
    drawFarTown(g, stage.layer("far", farTownPic), { width, y: ground - 112, shift: 120 });
    g.drawImage(
      stage.layer(`road${size}`, () => landingRoadPic(width, height, ground)),
      0,
      0,
    );
    treeSprites().forEach((tree, i) => {
      for (let x = 7 + i * 31; x < width; x += 71) stamp(g, tree, x, ground + 1 - tree.h, night);
    });
    const left = Math.round((width - CORNER_WIDTH) / 2);
    const corner = stage.pic(`corner${wide}`, () => cornerPic(wide));
    stamp(g, corner, left, ground + 7 - corner.h, night, 2);
    // two bites, then a look at the sky
    hero.act = !still && time % 6000 < 2400 ? "eat" : "happy";
    const sprite = hero.sprite(time);
    const feet = ground + 12;
    g.fillStyle = css("asp3", night);
    g.fillRect(left + 72, feet - 1, 16, 2);
    stamp(g, sprite, left + 70, feet - sprite.h, night, 2);
    const cat = catSprites().loaf[!still && time % 3400 > 1900 ? 1 : 0]!;
    stamp(g, cat, left + 92, feet - cat.h, night, 2);
  };
};
