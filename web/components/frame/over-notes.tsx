"use client";

import { useTranslations } from "next-intl";

import type { Trouble } from "@/components/home/home-facts";
import { TownLink } from "@/components/town/town";
import { TownText } from "@/components/town/town-text";
import { buttonClass } from "@/components/ui/button";
import { Plate } from "@/components/ui/panel";
import type { HoursLeft } from "@/lib/api";
import { fixPlace } from "@/lib/facts";
import { useFormat } from "@/lib/format";
import { useWords } from "@/lib/words";

/**
 * On top of the board: a note for each stretch over a limit, in the words of
 * Home. With a coming shift in it there is a way to put it right; without one,
 * the day from when to work again.
 */
export function OverNotes({ troubles, again }: { troubles: Trouble[]; again: HoursLeft | null }) {
  const t = useTranslations("Home");
  const f = useFormat();
  const words = useWords();
  const first = troubles.find((trouble) => trouble.canFix);
  return troubles.map((trouble) => {
    const { stretch, canFix } = trouble;
    const dates = words.overDates(stretch);
    return (
      <Plate
        key={`${stretch.worst.rule}${stretch.from}`}
        className="flex w-full items-center justify-between gap-2 py-1!"
      >
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-3">
            {stretch.worst.rule === "vacation_daily_cap" ? (
              <strong className="text-lead text-status-over">{words.over(stretch)}</strong>
            ) : (
              <TownText className="text-status-over">{words.over(stretch)}</TownText>
            )}
            <strong className="text-lead">{dates}</strong>
          </p>
          {canFix ? null : (
            <p>{again ? t("worked", { date: f.date(again.date, "weekday") }) : t("workedNoDay")}</p>
          )}
        </div>
        {canFix ? (
          <TownLink
            href={fixPlace(stretch)}
            aria-label={t("fixName", { range: dates })}
            className={buttonClass(
              trouble === first ? "danger" : "secondary",
              "md",
              "shrink-0 px-4",
            )}
          >
            {t("fix")}
          </TownLink>
        ) : null}
      </Plate>
    );
  });
}
