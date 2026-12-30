"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { AuthGate, useUser } from "@/components/app-shell";
import { BufferStep } from "@/components/onboarding/buffer-step";
import type { FormState } from "@/components/onboarding/form-state";
import { JobsStep } from "@/components/onboarding/jobs-step";
import {
  movingPlace,
  MovingRoom,
  PHONE_ROOM,
  type RoomThings,
} from "@/components/onboarding/moving-scene";
import { PermitStep } from "@/components/onboarding/permit-step";
import { LeaveQuestion, StepNav } from "@/components/onboarding/step-nav";
import { useBufferAnswer, usePermitAnswer } from "@/components/onboarding/use-answer";
import { STEPS, useStep } from "@/components/onboarding/use-step";
import { useWaysOn } from "@/components/onboarding/use-ways-on";
import { VacationsStep } from "@/components/onboarding/vacations-step";
import { PixelIcon } from "@/components/pixel-icon";
import { SceneBox, useScene } from "@/components/town/scene";
import { TownText } from "@/components/town/town-text";
import { useDoor, useTown } from "@/components/town/town";
import { Button } from "@/components/ui/button";
import { Panel, Plate } from "@/components/ui/panel";
import type { Job, PermitStatus, VacationPeriod } from "@/lib/api";
import { useQuery } from "@/lib/query";
import { letterOf } from "@/lib/facts";

const TITLES = ["permitTitle", "jobsTitle", "vacationsTitle", "bufferTitle"] as const;

/**
 * The first sign-in, in four short steps: the student moves into their room, and
 * each answer becomes a thing in it. Every step can be skipped.
 */
export function Onboarding() {
  return (
    <AuthGate>
      <MovingIn />
    </AuthGate>
  );
}

const CLOSED: FormState = { isOpen: false, unsaved: false };
const PERMIT_STEP = 1;
const JOBS_STEP = 2;
const VACATIONS_STEP = 3;
const BUFFER_STEP = 4;

function MovingIn() {
  const t = useTranslations("Onboarding");
  const tc = useTranslations("Common");
  const town = useTown();
  const { step, go, back } = useStep();
  const jobs = useQuery("jobs", (api) => api.listJobs());
  const vacations = useQuery("vacations", (api) => api.listVacations());
  const limits = useQuery("limits", (api) => api.getLimits());
  const permit = usePermitAnswer();
  const buffer = useBufferAnswer(limits.data);
  const [isMissing, setMissing] = useState(false);
  const [jobForm, setJobForm] = useState(CLOSED);
  const [vacationForm, setVacationForm] = useState(CLOSED);
  const [isFinished, setFinished] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // "Not yet" can only have been said by the student; the other is also what everyone begins with.
  const isWithout = useUser().permitStatus === "none";
  const hasPermit = permit.picked ?? (isWithout ? "none" : null);
  const things = useThings({
    permit: hasPermit,
    buffer: buffer.picked ?? limits.data?.safetyBufferMinutes ?? null,
    jobs: jobs.data,
    vacations: vacations.data,
    showJar: step === STEPS,
  });
  const scene = useMovingRoom(things, panelRef);
  const titleRef = useTitleFocus(step);

  const ways = useWaysOn({
    step,
    go,
    answers: [
      { step: PERMIT_STEP, answer: permit },
      { step: BUFFER_STEP, answer: buffer },
    ],
    unsaved: [
      ...(jobForm.unsaved ? [JOBS_STEP] : []),
      ...(vacationForm.unsaved ? [VACATIONS_STEP] : []),
    ],
    isSaving: () => !!panelRef.current?.querySelector('form [aria-busy="true"]'),
    onRefused: () => showProblem(panelRef.current),
    onLeave: () => {
      setFinished(true);
      town.go("/home");
    },
  });
  const form = step === JOBS_STEP ? jobForm : step === VACATIONS_STEP ? vacationForm : CLOSED;
  const isEmpty =
    (step === PERMIT_STEP && hasPermit === null) ||
    (step === JOBS_STEP && !jobs.data?.some((j) => !j.archived)) ||
    (step === VACATIONS_STEP && !vacations.data?.length);
  const next = () => {
    if (step === STEPS) void ways.leave("on");
    else if (step === PERMIT_STEP && isEmpty) setMissing(true);
    else void ways.next();
  };
  const stay = (of: number) => {
    ways.closeQuestion();
    if (of !== step) go(of);
    else focusForm(panelRef.current, of);
  };

  const steps = [
    <PermitStep
      key="permit"
      value={hasPermit}
      answer={permit}
      isMissing={isMissing}
      onPick={(value) => {
        setMissing(false);
        permit.pick(value);
      }}
    />,
    <JobsStep key="jobs" jobs={jobs} onForm={setJobForm} />,
    <VacationsStep
      key="vacations"
      limits={limits.data}
      vacations={vacations}
      onForm={setVacationForm}
    />,
    <BufferStep key="buffer" limits={limits} answer={buffer} />,
  ];

  return (
    <SceneBox
      boxRef={scene.boxRef}
      canvasRef={scene.canvasRef}
      className="min-h-svh min-[1000px]:flex min-[1000px]:flex-col"
    >
      <header className="absolute inset-x-0 top-0 flex flex-wrap items-center gap-2 p-2 pt-[max(8px,env(safe-area-inset-top))] max-[359px]:gap-0.5 max-[359px]:px-1">
        {step > 1 ? (
          <Button variant="secondary" onClick={back}>
            <PixelIcon name="back" />
            {tc("back")}
          </Button>
        ) : null}
        <Plate className="font-bold">{t("progress", { step, total: STEPS })}</Plate>
        <span className="flex-1" />
        <Button
          variant="secondary"
          busy={ways.waiting === "later" ? tc("saving") : undefined}
          onClick={() => void ways.leave("later")}
        >
          {t("later")}
        </Button>
      </header>
      <main
        id="main"
        className="px-2 pb-[max(12px,env(safe-area-inset-bottom))] min-[1000px]:mr-[calc(var(--u)*6)] min-[1000px]:flex min-[1000px]:w-[34rem] min-[1000px]:flex-1 min-[1000px]:flex-col min-[1000px]:justify-center min-[1000px]:self-end min-[1000px]:px-0 min-[1000px]:pt-20"
        style={{ paddingTop: scene.grid?.wide ? undefined : `calc(var(--u) * ${PHONE_ROOM})` }}
      >
        <div ref={panelRef} className="mx-auto w-full max-w-[34rem]" inert={isFinished}>
          <Panel className="flex flex-col gap-3">
            <h1 ref={titleRef} tabIndex={-1} className="text-balance outline-none">
              <TownText>{t(TITLES[step - 1]!)}</TownText>
            </h1>
            {/* All steps stay, so nothing typed is lost on the way back. */}
            {steps.map((body, i) => (
              <div
                key={body.key}
                data-step={i + 1}
                hidden={i + 1 !== step}
                className="flex flex-col gap-3"
              >
                {body}
              </div>
            ))}
            {ways.question ? (
              <LeaveQuestion question={ways.question} onStay={stay} />
            ) : (
              <StepNav
                isLast={step === STEPS}
                isBusy={ways.waiting === "on"}
                formOpen={form.isOpen}
                onSkip={isEmpty ? () => void ways.next() : undefined}
                onNext={isEmpty && step !== PERMIT_STEP ? undefined : next}
              />
            )}
          </Panel>
        </div>
      </main>
    </SceneBox>
  );
}

/** The reason stands at the answer, which may be below the edge or on another step. */
const showProblem = (panel: HTMLElement | null) =>
  window.setTimeout(() =>
    panel
      ?.querySelector("[data-step]:not([hidden]) [role='alert']")
      ?.scrollIntoView?.({ block: "nearest" }),
  );

/** Back to what was being typed. */
const focusForm = (panel: HTMLElement | null, step: number) =>
  panel?.querySelector<HTMLElement>(`[data-step="${step}"] form input`)?.focus();

/** What already stands in the room, from the answers so far and from the API. */
function useThings({
  permit,
  buffer,
  jobs = [],
  vacations = [],
  showJar,
}: {
  permit: PermitStatus | null;
  buffer: number | null;
  jobs?: Job[];
  vacations?: VacationPeriod[];
  showJar: boolean;
}): RoomThings {
  const [jarIsOut, setJarOut] = useState(showJar);
  if (showJar && !jarIsOut) setJarOut(true);
  return {
    permit: permit && permit !== "none",
    jobs: jobs
      .filter((j) => !j.archived)
      .map((j) => ({ color: j.color, letter: letterOf(j.name) })),
    vacations: vacations.length,
    bufferMinutes: jarIsOut ? buffer : null,
  };
}

/** The room behind the text box, and the walk out of it. */
function useMovingRoom(things: RoomThings, panelRef: React.RefObject<HTMLDivElement | null>) {
  const room = useRef<MovingRoom | null>(null);
  const scene = useScene((frame, grid) => {
    const left = Math.round((panelRef.current?.offsetLeft ?? 0) / grid.unit);
    room.current?.draw(frame, movingPlace(grid, left), things);
  });
  const { stage, grid, boxRef } = scene;
  useEffect(() => {
    if (!stage) return;
    room.current = new MovingRoom(stage);
    stage.redraw();
    return () => {
      room.current = null;
    };
  }, [stage]);
  useDoor(stage !== null, {
    leave: async () => {
      const at = await room.current?.leave();
      const box = boxRef.current?.getBoundingClientRect();
      return at && box && grid
        ? { x: box.left + at.x * grid.unit, y: box.top + at.y * grid.unit }
        : null;
    },
  });
  return scene;
}

/** A new step is read out from its title. */
function useTitleFocus(step: number) {
  const title = useRef<HTMLHeadingElement>(null);
  const last = useRef(step);
  useEffect(() => {
    if (last.current === step) return;
    last.current = step;
    title.current?.focus({ preventScroll: true });
  }, [step]);
  return title;
}
