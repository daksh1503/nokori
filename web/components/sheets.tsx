"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { CheckSheet, type CheckValues } from "@/components/check-sheet";
import type { ShiftFormValues } from "@/components/shift-form";
import { ShiftSheet, toInput, type ShiftSheetState } from "@/components/shift-sheet";
import { useToast } from "@/components/ui/toast";
import { ApiError, overlapConflicts, type Shift } from "@/lib/api";
import { clockAt } from "@/lib/clock";
import { addDays } from "@/lib/dates";
import { useQuery } from "@/lib/query";
import { firstFreeDay, PAST } from "@/lib/rolling";
import { shiftsKey, shiftToInput, useShiftMutations } from "@/lib/shifts";
import { minuteOf } from "@/lib/track";

/** What a new shift starts from: a usual evening shift. */
const USUAL = { start: "17:00", end: "22:00" };

type Sheets = {
  /** Opens the add-shift sheet (optionally on a date or prefilled) or edits a shift. */
  openShift: (opts?: { date?: string; shift?: Shift; prefill?: Partial<ShiftFormValues> }) => void;
  /** Opens "Can I take this shift?". */
  openCheck: (opts?: { date?: string }) => void;
  /** Removes a shift the student has said yes to, and offers Undo. */
  removeShift: (shift: Shift) => Promise<void>;
};

const SheetsContext = createContext<Sheets | null>(null);

export function useSheets(): Sheets {
  const v = useContext(SheetsContext);
  if (!v) throw new Error("useSheets: missing <SheetsProvider>");
  return v;
}

function valuesOf(s: Shift): ShiftFormValues {
  return {
    jobId: s.jobId,
    branchId: s.branchId ?? "",
    date: s.date,
    start: s.start,
    end: s.end,
    breakMinutes: String(s.breakMinutes || ""),
    note: s.note,
  };
}

/** Whether a key press came from a text field (where shortcuts must not fire). */
function typing(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

export function SheetsProvider({
  today,
  timeZone,
  children,
}: {
  today: string;
  timeZone: string;
  children: ReactNode;
}) {
  const t = useTranslations("Shift");
  const te = useTranslations("Errors");
  const tc = useTranslations("Common");
  const toast = useToast();
  const mutations = useShiftMutations();
  const [shift, setShift] = useState<ShiftSheetState | null>(null);
  // A sheet can reopen while its last copy is still sliding away; the count
  // makes each opening a fresh one.
  const openings = useRef(0);
  const [check, setCheck] = useState<CheckValues | null>(null);

  // The same shifts Home reads. A new shift starts on the first day it fits,
  // not on a warning that you already work then.
  const from = addDays(today, -PAST - 1);
  const to = addDays(today, 27);
  const { data: shifts } = useQuery(shiftsKey(from, to), (api) => api.listShifts(from, to));
  const freeDay = useCallback(
    () =>
      firstFreeDay(shifts ?? [], today, clockAt(Date.now(), timeZone).minute, {
        from: minuteOf(USUAL.start),
        to: minuteOf(USUAL.end),
      }),
    [shifts, today, timeZone],
  );

  const openShift: Sheets["openShift"] = useCallback(
    (opts = {}) => {
      setCheck(null);
      const opening = ++openings.current;
      setShift(
        opts.shift
          ? { opening, editing: opts.shift, values: valuesOf(opts.shift) }
          : {
              opening,
              values: {
                jobId: "",
                branchId: "",
                date: opts.date ?? freeDay(),
                ...USUAL,
                breakMinutes: "",
                note: "",
                ...opts.prefill,
              },
            },
      );
    },
    [freeDay],
  );

  const openCheck: Sheets["openCheck"] = useCallback(
    (opts = {}) => {
      setShift(null);
      setCheck({ date: opts.date ?? freeDay(), ...USUAL, breakMinutes: "" });
    },
    [freeDay],
  );

  // Desktop shortcuts (SPEC §13): N = new shift, C = check a shift.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e) || shift || check) return;
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        openShift();
      } else if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        openCheck();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openShift, openCheck, shift, check]);

  const busy = useRef(false);
  useEffect(() => {
    busy.current = !!shift || !!check;
  }, [shift, check]);

  const save = async (values: ShiftFormValues, editing?: Shift) => {
    setShift(null); // optimistic: the calendar already shows the change
    try {
      if (editing) await mutations.update(editing, toInput(values));
      else await mutations.create(toInput(values));
      toast({ kind: "success", message: t("saved") });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : te("generic");
      const reopen = () => {
        setCheck(null);
        setShift({
          opening: ++openings.current,
          editing,
          values,
          serverError: { message, conflicts: overlapConflicts(err) ?? undefined },
        });
      };
      // Another sheet may be open by now, with something typed into it.
      if (!busy.current) reopen();
      else
        toast({
          kind: "error",
          message: te("saveFailed", { message }),
          action: { label: t("reopen"), run: reopen },
        });
    }
  };

  const remove = async (s: Shift) => {
    setShift(null);
    try {
      await mutations.remove(s);
      toast({
        kind: "success",
        message: t("deleted"),
        action: {
          label: tc("undo"),
          run: () =>
            void mutations.create(shiftToInput(s)).catch((err: unknown) =>
              toast({
                kind: "error",
                message: te("saveFailed", { message: err instanceof Error ? err.message : "" }),
              }),
            ),
        },
      });
    } catch (err) {
      toast({
        kind: "error",
        message: te("deleteFailed", { message: err instanceof Error ? err.message : "" }),
      });
    }
  };

  const latestRemove = useRef(remove);
  useEffect(() => {
    latestRemove.current = remove;
  });
  const removeShift = useCallback((s: Shift) => latestRemove.current(s), []);
  const value = useMemo(
    () => ({ openShift, openCheck, removeShift }),
    [openShift, openCheck, removeShift],
  );

  return (
    <SheetsContext.Provider value={value}>
      {children}
      <ShiftSheet state={shift} onClose={() => setShift(null)} onSave={save} onDelete={remove} />
      <CheckSheet
        initial={check}
        onClose={() => setCheck(null)}
        onAdd={(c) => openShift({ prefill: { ...c } })}
      />
    </SheetsContext.Provider>
  );
}
