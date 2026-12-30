import { HomePlay } from "@/components/home/home-play";
import {
  bentoFor,
  drawHome,
  streetFor,
  type HomeColors,
  type HomePlan,
} from "@/components/home/home-scene";
import { boxFill, boxPlaces, energyFor } from "@/components/home/lunch-box";
import type { HoursLeft } from "@/lib/api";
import type { Grid } from "@/lib/pixel/stage";

import type { SceneModule } from "./use-lazy-scene";

/*
 * The real picture of Home (components/home) with the sample day in it, so that
 * the landing page can never show another Nokori than the one inside.
 */

export type LunchView = {
  left: HoursLeft;
  bufferMinutes: number;
  colors: HomeColors;
  /** Where the words in the sky end, and where street, box and text box are, in dots. */
  sky: number;
  street: number;
  box: { x: number; y: number };
  panelRight: number;
};

/** What the HTML must keep free for the street and the lunch box. */
export function lunchSizes(grid: Grid, { binding }: HoursLeft, bufferMinutes: number) {
  const street = streetFor(grid);
  const { w, h, insideHeight } = bentoFor(boxPlaces(binding, bufferMinutes), grid);
  return { street: street.bench - street.skyline, box: { w, h, insideHeight } };
}

export const makePainter: SceneModule<LunchView>["makePainter"] = (stage) => {
  const play = new HomePlay(stage, false);
  let isTold = false;
  return (frame, grid, view) => {
    const { wide, width, height } = grid;
    const { binding } = view.left;
    const street = streetFor(grid);
    const top = view.street - street.skyline;
    const plan: HomePlan = {
      wide,
      width,
      height,
      street,
      top,
      bento: bentoFor(boxPlaces(binding, view.bufferMinutes), grid),
      boxX: view.box.x,
      boxY: view.box.y,
      signCovered: view.sky > top + 13,
      benchFree: wide && width - view.panelRight > 60 ? view.panelRight : null,
    };
    play.setPlan(plan);
    if (!isTold) {
      isTold = true;
      const fill = boxFill(binding, view.bufferMinutes);
      play.show({ fill, energy: energyFor(binding, true) }, null);
    }
    play.tick(frame.time, frame.night);
    drawHome(frame, plan, play, view.colors);
  };
};
