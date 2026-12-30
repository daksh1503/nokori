import type { Frame } from "@/lib/pixel/stage";
import { farTownPic } from "@/lib/pixel/town";

/** The hills and houses far away, moved to the left by `shift` dots. Every second piece is turned round, so the pieces meet. */
export function drawFarTown({ g, stage }: Frame, width: number, y: number, shift: number): void {
  const far = stage.layer("far", farTownPic);
  for (let i = Math.floor(shift / far.width); i * far.width - shift < width; i++) {
    const x = i * far.width - shift;
    const isTurned = i % 2 !== 0;
    g.save();
    g.translate(isTurned ? x + far.width : x, y);
    if (isTurned) g.scale(-1, 1);
    g.drawImage(far, 0, 0);
    g.restore();
  }
}
