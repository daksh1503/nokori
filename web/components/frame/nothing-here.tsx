"use client";

import { useTranslations } from "next-intl";

import { TownLink } from "@/components/town/town";
import { buttonClass } from "@/components/ui/button";

import { DarkStreet } from "./dark-street";

/** An address that leads nowhere. */
export function NothingHere() {
  const t = useTranslations("NotFound");
  return (
    <main className="flex flex-1 flex-col">
      <DarkStreet title={t("title")} what={t("what")}>
        <p>{t("body")}</p>
        <TownLink href="/home" className={buttonClass("primary")}>
          {t("back")}
        </TownLink>
      </DarkStreet>
    </main>
  );
}
