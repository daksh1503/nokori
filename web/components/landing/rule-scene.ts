import { TownMap } from "@/lib/pixel/map";
import type { DateRange, TownDay } from "@/lib/pixel/model";
import { colourNumber, Pic, stampAll } from "@/lib/pixel/px";
import type { Road } from "@/lib/pixel/road";

import type { SceneModule } from "./use-lazy-scene";

/** Two weeks of the town map, with the futon asleep across both. */
export type RuleView = {
  days: TownDay[];
  over: DateRange;
  road: Road;
  /** Where the map begins, in dots from the top. */
  top: number;
};

const meadowPic = (W: number, H: number): Pic =>
  new Pic(W, H).rect(0, 0, W, H, "grn2").dither(0, 0, W, H, "grn3", 0.3);

/**
 * The town's ground speaks of time: snow, grass, bare earth. The two weeks are
 * only an example, so they stand on plain pavement.
 */
function pave(ground: Pic, road: Road): Pic {
  const earth = new Set(["pla1", "pla2", "pla3"].map(colourNumber));
  for (let r = 0; r < road.rows; r++) {
    const from = road.rowTop(r) + road.floor - 8;
    for (let y = from; y < road.roadY(r) - 4; y++) {
      for (let x = 0; x < ground.w; x++) {
        if (!earth.has(ground.i[y * ground.w + x]!)) continue;
        ground.dot(x, y, y < from + 4 ? "con0" : (x + y * 3) % 7 ? "con1" : "con2");
      }
    }
  }
  return ground;
}

export const makePainter: SceneModule<RuleView>["makePainter"] = () => {
  let map: TownMap | null = null;
  return ({ g, stage, night, time, still }, { width, height }, { days, over, road, top }) => {
    if (map?.road !== road) map = new TownMap({ days, over: [over], frame: null }, road);
    const town = map;
    g.drawImage(
      stage.layer(`meadow${width}x${height}`, () => meadowPic(width, height)),
      0,
      0,
    );
    g.drawImage(
      stage.layer(`map${width}`, () => pave(town.ground, road)),
      0,
      top,
    );
    const moving = !still;
    const things = town.things({ time: moving ? time : 0, moving });
    stampAll(
      g,
      things.map((t) => ({ ...t, y: t.y + top })),
      night,
    );
  };
};
