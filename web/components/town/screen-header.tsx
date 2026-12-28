import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { buttonClass } from "@/components/ui/button";

import { TownLink } from "./town";
import { TownText } from "./town-text";

/** The top of every screen but Home: the way back to the street, the title, and its choices. */
export function ScreenHeader({ title, children }: { title: string; children?: ReactNode }) {
  const t = useTranslations("Common");
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2 p-2">
      <TownLink href="/home" className={buttonClass("secondary")}>
        <PixelIcon name="back" />
        {t("back")}
      </TownLink>
      <TownText as="h1" className="min-w-0 flex-1 rim">
        {title}
      </TownText>
      {children}
    </header>
  );
}
