import { tintedPixels } from "@/lib/pixel/px";
import { logoPic } from "@/lib/pixel/things";

/** One path for each colour: runs of dots, row by row. */
function pathsByColour(): Map<string, string> {
  const pic = logoPic();
  const pixels = tintedPixels(pic, 0, 2);
  const paths = new Map<string, string>();
  for (let y = 0; y < pic.h; y++) {
    for (let x = 0; x < pic.w;) {
      const colour = pixels[y * pic.w + x]!;
      let end = x + 1;
      while (end < pic.w && pixels[y * pic.w + end] === colour) end++;
      if (colour) {
        const key = hex(colour);
        paths.set(key, `${paths.get(key) ?? ""}M${x} ${y}h${end - x}v1H${x}z`);
      }
      x = end;
    }
  }
  return paths;
}

/** The pixels are ABGR numbers, as a canvas keeps them. */
const hex = (abgr: number): string =>
  `#${[abgr, abgr >> 8, abgr >> 16].map((c) => (c & 255).toString(16).padStart(2, "0")).join("")}`;

/**
 * The name cut in cedar, for the first screen. It is drawn on the server, so
 * that it stands there before any script runs. Decoration: the page says the
 * name in words.
 */
export function LogoPicture() {
  const { w, h } = logoPic();
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={{ width: `calc(var(--u) * ${w})`, height: `calc(var(--u) * ${h})` }}
    >
      {[...pathsByColour()].map(([colour, d]) => (
        <path key={colour} fill={colour} d={d} />
      ))}
    </svg>
  );
}
