import { iconPath, type IconName } from "@/lib/icons";

/**
 * A drawn icon in the colour of the text. Always hidden from screen readers:
 * the words beside it, or the control's own name, say what it means.
 * Icons beside text and in controls keep the default, 2px to a dot (24px).
 */
export function PixelIcon({
  name,
  dot = 2,
  className = "",
}: {
  name: IconName;
  dot?: 2 | 3 | 4;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 12 12"
      width={12 * dot}
      height={12 * dot}
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={iconPath(name)} />
    </svg>
  );
}
