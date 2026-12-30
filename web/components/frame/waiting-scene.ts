import type { Frame, Grid } from "@/lib/pixel/stage";
import { farTownPic, skyPic } from "@/lib/pixel/town";

import { drawFarTown } from "./far-town";

/** The sky over the sleeping town, before anybody knows who is there. */
export function drawWaitingSky({ g, stage }: Frame, { width: W, height: H }: Grid): void {
  g.drawImage(
    stage.layer(`sky${W}x${H}`, () => skyPic(W, H, Math.round(H * 0.7))),
    0,
    0,
  );
  const far = stage.layer("far", farTownPic);
  drawFarTown(g, far, W, H - far.height);
}
