"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { CheckSheet, type CheckValues } from "@/components/check-sheet";
import type { ShiftFormValues } from "@/components/shift-form";
import { ShiftSheet, toInput, type ShiftSheetState } from "@/components/shift-sheet";
import { useToast } from "@/components/ui/toast";
import { ApiError, overlapConflicts, type Shift } from "@/lib/api";
import { shiftToInput, useShiftMutations } from "@/lib/shifts";

type Sheets = {
  /** Opens the add-shift sheet (optionally on a date or prefilled) or edits a shift. */
  openShift: (opts?: { date?: string; shift?: Shift; prefill?: Partial<ShiftFormValues> }) => void;
  /** Opens "Can I take this shift?". */
  openCheck: (opts?: { date?: string }) => void;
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

export function SheetsProvider({ today, children }: { today: string; children: ReactNode }) {
  const t = useTranslations("Shift");
  const te = useTranslations("Errors");
  const tc = useTranslations("Common");
  const toast = useToast();
  const mutations = useShiftMutations();
  const [shift, setShift] = useState<ShiftSheetState | null>(null);
  const [check, setCheck] = useState<CheckValues | null>(null);

  const openShift: Sheets["openShift"] = useCallback(
    (opts = {}) => {
      setCheck(null);
      setShift(
        opts.shift
          ? { editing: opts.shift, values: valuesOf(opts.shift) }
          : {
              values: {
                jobId: "",
                branchId: "",
                date: opts.date ?? today,
                start: "17:00",
                end: "22:00",
                breakMinutes: "",
                note: "",
                ...opts.prefill,
              },
            },
      );
    },
    [today],
  );

  const openCheck: Sheets["openCheck"] = useCallback(
    (opts = {}) => {
      setShift(null);
      setCheck({ date: opts.date ?? today, start: "17:00", end: "22:00", breakMinutes: "" });
    },
    [today],
  );

  // Desktop shortcuts (SPEC §13): N = new shift, C = check a shift.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e) || shift || check) return;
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

  const save = async (values: ShiftFormValues, editing?: Shift) => {
    setShift(null); // optimistic: the calendar already shows the change
    try {
      if (editing) await mutations.update(editing, toInput(values));
      else await mutations.create(toInput(values));
      toast({ kind: "success", message: t("saved") });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : te("generic");
      setShift({
        editing,
        values,
        serverError: { message, conflicts: overlapConflicts(err) ?? undefined },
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

  const value = useMemo(() => ({ openShift, openCheck }), [openShift, openCheck]);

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
