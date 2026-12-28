/** The rice ball of Nokori's icon, 16 × 16 dots: one hour (docs/DESIGN.md §1). */
const ROWS = [
  "................",
  "......kkkk......",
  ".....kwwwwk.....",
  "....kwwwwwwk....",
  "....kwwwwwwk....",
  "...kwwwwwwwwk...",
  "...kwwwwwwwwk...",
  "..kwwwwwwwwwsk..",
  "..kwwkwwwwkwsk..",
  ".kwwwkwwwwkwwsk.",
  ".kwppwwkkwwppsk.",
  ".kwwwnnnnnnwwsk.",
  ".kwwwnmnnnnwssk.",
  ".kswwnnnnnnsssk.",
  "..kkkkkkkkkkkk..",
  "................",
];
const COLOURS: Record<string, string> = {
  k: "#2a2036",
  w: "#fffaf0",
  s: "#cfcbd2",
  p: "#f7a9a0",
  n: "#294c41",
  m: "#3c7049",
};

const PATHS = Object.entries(COLOURS).map(([key, colour]) => {
  let d = "";
  ROWS.forEach((row, y) => {
    for (const run of row.matchAll(new RegExp(`${key}+`, "g")))
      d += `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`;
  });
  return { colour, d };
});

export function Onigiri({ dot = 2, className = "" }: { dot?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={16 * dot}
      height={16 * dot}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {PATHS.map((p) => (
        <path key={p.colour} fill={p.colour} d={p.d} />
      ))}
    </svg>
  );
}
