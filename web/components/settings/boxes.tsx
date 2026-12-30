"use client";

import { useTranslations } from "next-intl";

import { useUser } from "@/components/app-shell";
import { ErrorState, Loading } from "@/components/ui/states";

import { SettingBox } from "./box-parts";
import { JobsBox } from "./jobs-box";
import { BufferBox, LawBox, LimitsBox } from "./limits-boxes";
import { LeaveBox, LightBox, MovementBox, NameBox, PermitBox } from "./other-boxes";
import type { Thing } from "./room-scene";
import type { RoomData } from "./setting-list";
import { TimezoneBox } from "./timezone-picker";
import { VacationsBox } from "./vacations-box";

const limitBoxes = { limits: LimitsBox, buffer: BufferBox, law: LawBox };
const otherBoxes = {
  permit: PermitBox,
  light: LightBox,
  movement: MovementBox,
  name: NameBox,
  leave: LeaveBox,
  jobs: JobsBox,
};

/** The text box of the thing that was touched. */
export function Box({
  thing,
  limits,
  onClose,
}: {
  thing: Thing;
  limits: RoomData["limits"];
  onClose: () => void;
}) {
  const t = useTranslations("Settings");
  const user = useUser();
  if (thing === "vacations") return <VacationsBox limits={limits.data} onClose={onClose} />;
  if (thing === "limits" || thing === "buffer" || thing === "law") {
    if (limits.data) {
      const LimitBox = limitBoxes[thing];
      return <LimitBox limits={limits.data} onClose={onClose} />;
    }
    return (
      <SettingBox title={t(`sign.${thing}`)} onClose={onClose}>
        {limits.error ? <ErrorState error={limits.error} onRetry={limits.refetch} /> : <Loading />}
      </SettingBox>
    );
  }
  if (thing === "timezone") return <TimezoneBox user={user} onClose={onClose} />;
  const OtherBox = otherBoxes[thing];
  return <OtherBox onClose={onClose} />;
}
