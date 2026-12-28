import type { ElementType, HTMLAttributes } from "react";

import { TOWN_8, TOWN_16 } from "@/lib/town-letters";

type Size = "big" | "biggest" | "small";
const faces: Record<Size, { letters: string; town: string; read: string }> = {
  big: { letters: TOWN_16, town: "town", read: "town-read" },
  biggest: { letters: TOWN_16, town: "town-2x", read: "town-2x-read" },
  small: { letters: TOWN_8, town: "town-sm", read: "town-sm-read" },
};

/** Whether the pixel face can write the whole text. */
export const townCanWrite = (text: string, size: Size): boolean =>
  [...text].every((c) => c === "\u00a0" || c === "\n" || faces[size].letters.includes(c));

/**
 * Lettering of the town: `big` for the one answer of a screen (`biggest` on
 * wide screens), `small` for short headings and figures. Text with a letter
 * the pixel face does not have, as in Vietnamese, is set in the reading face as
 * a whole: two faces never mix in one text.
 */
export function TownText({
  children,
  size = "small",
  as: Tag = "span",
  className = "",
  ...rest
}: { children: string; size?: Size; as?: ElementType } & HTMLAttributes<HTMLElement>) {
  const face = faces[size];
  return (
    <Tag
      className={`${townCanWrite(children, size) ? face.town : face.read} ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
}
