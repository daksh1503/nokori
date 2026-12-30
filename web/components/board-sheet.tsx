"use client";

import { useTranslations } from "next-intl";

import { BoardRoof } from "@/components/frame/board-roof";
import { ComingShifts } from "@/components/frame/coming-shifts";
import { Cork } from "@/components/frame/cork";
import { useUser } from "@/components/frame/user";
import { useShortScreen } from "@/components/check/use-short-screen";
import { PixelIcon } from "@/components/pixel-icon";
import { TownLink } from "@/components/town/town";
import { Button } from "@/components/ui/button";
import { Plate, Sign } from "@/components/ui/panel";
import { Sheet } from "@/components/ui/sheet";
import type { DateString, Shift } from "@/lib/api";
import { useQuery } from "@/lib/query";

/** The notice board: the coming shifts as slips, and "Add a shift". */
export function BoardSheet({
  open,
  onClose,
  today,
  isAgain,
  added = null,
  onAdd,
  onCheck,
  onOpenShift,
}: {
  open: boolean;
  onClose: () => void;
  today: DateString;
  /** Open again after another sheet: nothing is pinned up anew. */
  isAgain?: boolean;
  /** The shift that was added last. When it comes while the board is open, it is pinned up. */
  added?: Shift | null;
  onAdd: () => void;
  onCheck: () => void;
  onOpenShift: (shift: Shift) => void;
}) {
  const t = useTranslations("Board");
  const isLow = useShortScreen(480);
  const keys = <Keys onAdd={onAdd} onCheck={onCheck} />;
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      scene={<BoardRoof className="[@media(max-height:560px)]:hidden" />}
      wall={<Cork />}
      title={
        <Sign className="flex-wrap gap-y-0!">
          {t("title")}{" "}
          <span lang="ja" className="whitespace-nowrap">
            {t("titleJa")}
          </span>
        </Sign>
      }
      bar={isLow ? undefined : keys}
    >
      <div className="flex min-h-full flex-col gap-3 pt-1 pb-2">
        {/* in a low window the shifts need the room: the keys scroll away with them */}
        {isLow ? keys : null}
        <PermitNote />
        <ComingShifts today={today} isAgain={isAgain} added={added} onOpen={onOpenShift} />
      </div>
    </Sheet>
  );
}

function Keys({ onAdd, onCheck }: { onAdd: () => void; onCheck: () => void }) {
  const t = useTranslations("Board");
  const jobs = useQuery("jobs", (api) => api.listJobs());
  // Without a job, adding one is the main thing to do; the board says so.
  const hasJobs = jobs.data?.some((j) => !j.archived) ?? true;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant={hasJobs ? "primary" : "secondary"}
        className="flex-auto sm:flex-none"
        aria-keyshortcuts="N"
        data-board="add"
        onClick={onAdd}
      >
        <PixelIcon name="plus" />
        {t("add")}
      </Button>
      <Button
        variant="secondary"
        className="flex-auto sm:flex-none"
        aria-keyshortcuts="C"
        data-board="check"
        onClick={onCheck}
      >
        {t("check")}
      </Button>
    </div>
  );
}

/** Without a permit no shift is allowed, so the board says it before the shifts. */
function PermitNote() {
  const t = useTranslations("Board");
  const facts = useTranslations("Facts");
  if (useUser().permitStatus !== "none") return null;
  return (
    <Plate className="flex w-full flex-wrap items-center gap-x-3">
      <div className="flex-1 basis-48">
        <p className="font-bold text-status-caution">{facts("noPermit")}</p>
        <p>{t("permitBody")}</p>
      </div>
      <TownLink href="/settings#permit" className="btn btn-ghost px-0! text-link!">
        {t("permitLink")}
      </TownLink>
    </Plate>
  );
}
