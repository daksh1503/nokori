import { useTranslations } from "next-intl";
import type { CSSProperties, ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { buttonClass } from "@/components/ui/button";

import { TownLink } from "./town";
import { TownText } from "./town-text";

/** Letters painted on the picture are as large as it, whatever the size of the text is. */
export const paintedSize: CSSProperties = { fontSize: "calc(var(--u) * 10)" };

/** The top of every screen but Home: the way back to the street, the title, and its choices. */
export function ScreenHeader({
  title,
  isPainted = false,
  children,
}: {
  title: string;
  /**
   * The title lies in the picture and stays as large as it: things hang right below.
   * Beside a very large Back it would cover them, so there it is only spoken.
   */
  isPainted?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("Common");
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2 p-2">
      <TownLink href="/home" className={buttonClass("secondary")}>
        <PixelIcon name="back" />
        {t("back")}
      </TownLink>
      <TownText
        as="h1"
        className={`min-w-0 flex-1 rim ${isPainted ? "max-[13em]:sr-only" : ""}`}
        style={isPainted ? paintedSize : undefined}
      >
        {title}
      </TownText>
      {children}
    </header>
  );
}
