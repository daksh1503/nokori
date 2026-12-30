/**
 * Lays the far town along the whole width. Every second piece is mirrored, so
 * that the hills go on without a break where two pieces meet.
 */
export function drawFarTown(
  g: CanvasRenderingContext2D,
  piece: HTMLCanvasElement,
  width: number,
  y: number,
): void {
  for (let x = -60, k = 0; x < width; x += piece.width, k++) {
    if (k % 2 === 0) {
      g.drawImage(piece, x, y);
      continue;
    }
    g.save();
    g.translate(x + piece.width, y);
    g.scale(-1, 1);
    g.drawImage(piece, 0, 0);
    g.restore();
  }
}
