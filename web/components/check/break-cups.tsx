"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { Sprite } from "@/components/town/sprite";
import { TextField } from "@/components/ui/field";
import { Plate, Sign } from "@/components/ui/panel";
import { useFormat } from "@/lib/format";
import { cupPic, pencilSprite } from "@/lib/pixel/extra";
import { once } from "@/lib/pixel/px";

import { NameTag, Shelf, shelfChoice } from "./shelf";

/** The usual breaks; the longer the break, the more tea in the cup. */
const CUPS = [
  { minutes: "", pic: once(() => cupPic(0)) },
  { minutes: "30", pic: once(() => cupPic(2)) },
  { minutes: "45", pic: once(() => cupPic(3)) },
  { minutes: "60", pic: once(() => cupPic(4)) },
];

export const isBreak = (minutes: string): boolean => /^\d{0,3}$/.test(minutes);

/** An unpaid break: a cup from the shelf, or any number of minutes. */
export function BreakCups({
  value,
  onChange,
}: {
  value: string;
  onChange: (minutes: string) => void;
}) {
  const t = useTranslations("Shift");
  const f = useFormat();
  const name = useId();
  const [isOther, setIsOther] = useState(false);
  const isWritten = isOther || !CUPS.some((c) => c.minutes === value);
  const cups = [
    ...CUPS.map(({ minutes, pic }) => ({
      key: minutes || "none",
      label: minutes ? f.duration(Number(minutes)) : t("breakNone"),
      pic,
      isPicked: !isWritten && value === minutes,
      pick: () => {
        setIsOther(false);
        onChange(minutes);
      },
    })),
    {
      key: "other",
      label: t("breakOther"),
      pic: pencilSprite,
      isPicked: isWritten,
      pick: () => setIsOther(true),
    },
  ];
  return (
    <div className="flex flex-col gap-2">
      <fieldset className="min-w-0">
        <legend>
          <Sign className="text-tight">{t("break")}</Sign>
        </legend>
        <div className="relative -mt-2 grid grid-cols-5">
          <Shelf className="bottom-[calc(1.5rem+var(--u)*1)]" />
          {cups.map((c) => (
            <label key={c.key} className={`${shelfChoice} flex-col items-center justify-end pt-2`}>
              <input
                type="radio"
                name={name}
                value={c.key}
                checked={c.isPicked}
                onChange={c.pick}
                className="sr-only"
              />
              <span className="mb-[calc(var(--u)*3)] flex min-h-[calc(var(--u)*14)] items-end group-has-checked:-translate-y-[calc(var(--u)*3)]">
                <Sprite pic={c.pic} lit />
              </span>
              <NameTag className="text-label">{c.label}</NameTag>
            </label>
          ))}
        </div>
      </fieldset>
      {isWritten ? (
        <Plate>
          <TextField
            label={t("breakMinutes")}
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            value={value}
            error={isBreak(value) ? undefined : t("breakError")}
            onChange={(e) => onChange(e.target.value.trim())}
          />
        </Plate>
      ) : null}
    </div>
  );
}
