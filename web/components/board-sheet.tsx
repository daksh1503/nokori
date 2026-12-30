"use client";

import { useTranslations } from "next-intl";

import { ComingShifts } from "@/components/frame/coming-shifts";
import { Cork } from "@/components/frame/cork";
import { useUser } from "@/components/frame/user";
import { PixelIcon } from "@/components/pixel-icon";
import { SceneBox, useScene } from "@/components/town/scene";
import { TownLink } from "@/components/town/town";
import { Button } from "@/components/ui/button";
import { Plate, Sign } from "@/components/ui/panel";
import { Sheet } from "@/components/ui/sheet";
import type { DateString, Shift } from "@/lib/api";
import { useQuery } from "@/lib/query";

import { drawBoardRoof } from "./board-scene";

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
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !next && onClose()}
      scene={<Roof />}
      wall={<Cork />}
      title={
        <Sign>
          {t("title")} <span lang="ja">{t("titleJa")}</span>
        </Sign>
      }
      bar={<Keys onAdd={onAdd} onCheck={onCheck} />}
    >
      <div className="flex min-h-full flex-col gap-3 pt-1 pb-2">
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

function Roof() {
  const scene = useScene(drawBoardRoof);
  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      className="h-[calc(var(--u)*34)] shrink-0 [@media(max-height:560px)]:hidden"
    />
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
