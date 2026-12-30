import type { Frame, Grid } from "@/lib/pixel/stage";
import { drawFarTown } from "@/lib/pixel/far";
import { farTownPic, skyPic } from "@/lib/pixel/town";

/** The sky over the sleeping town, before anybody knows who is there. */
export function drawWaitingSky({ g, stage }: Frame, { width: W, height: H }: Grid): void {
  g.drawImage(
    stage.layer(`sky${W}x${H}`, () => skyPic(W, H, Math.round(H * 0.7))),
    0,
    0,
  );
  const far = stage.layer("far", farTownPic);
  drawFarTown(g, far, { width: W, y: H - far.height, shift: 60 });
}
