/**
 * Lays the hills and houses far away along the whole width, moved to the left by
 * `shift` dots. Every second piece is mirrored, so that the hills go on without a
 * break where two pieces meet.
 */
export function drawFarTown(
  g: CanvasRenderingContext2D,
  piece: HTMLCanvasElement,
  { width, y, shift }: { width: number; y: number; shift: number },
): void {
  for (let i = Math.floor(shift / piece.width); i * piece.width - shift < width; i++) {
    const x = i * piece.width - shift;
    if (i % 2 === 0) {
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
