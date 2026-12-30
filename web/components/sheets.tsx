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

import { BoardSheet } from "@/components/board-sheet";
import { CheckSheet, type CheckValues } from "@/components/check-sheet";
import type { ShiftFormValues } from "@/components/shift-form";
import { ShiftSheet, toInput, type ShiftSheetState } from "@/components/shift-sheet";
import { useToast } from "@/components/ui/toast";
import { usePathname } from "@/i18n/navigation";
import { ApiError, overlapConflicts, type Shift } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { shiftToInput, useShiftMutations } from "@/lib/shifts";
import { useBackEntry } from "@/lib/use-back-closes";

type Sheets = {
  /** Opens the add-shift sheet (optionally on a date or prefilled) or edits a shift. */
  openShift: (opts?: { date?: string; shift?: Shift; prefill?: Partial<ShiftFormValues> }) => void;
  /** Opens "Can I take this shift?". */
  openCheck: (opts?: { date?: string }) => void;
  /** Opens the notice board: the coming shifts. */
  openBoard: () => void;
  /** Removes a shift and offers Undo. The caller has asked before. */
  removeShift: (shift: Shift) => Promise<void>;
  /** The newest change made here, so that a screen can show it happening. */
  lastChange: ShiftChange | null;
};

export type ShiftChange = { kind: "added" | "changed" | "removed"; shift: Shift; at: number };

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

const inSheet = (el: Element | null) => !!el?.closest("[data-sheet]");

/**
 * One sheet can open another. When the last one closes, the focus goes back to
 * what opened the first: Sheet itself only knows the one before it, which is gone.
 */
function useFocusReturn(anyOpen: boolean) {
  const opener = useRef<HTMLElement | null>(null);
  const remember = useCallback(() => {
    const el = document.activeElement;
    if (inSheet(el)) return;
    opener.current = el instanceof HTMLElement && el !== document.body ? el : null;
  }, []);
  useEffect(() => {
    if (!anyOpen) return;
    return () => {
      setTimeout(() => {
        const el = opener.current;
        if (el?.isConnected && !document.querySelector("[data-sheet]")) el.focus();
      }, AFTER_RADIX_MS);
    };
  }, [anyOpen]);
  return remember;
}

/** Radix waits a moment before it gives the focus back; what comes later wins. */
const AFTER_RADIX_MS = 30;

/** What on the board led to another sheet: one of its two keys, or the slip with this id. */
type BoardPlace = "add" | "check" | { slip: string };

/** Back on the board: the focus goes to what led away from it, or to "Add a shift". */
function focusOnBoard(place: BoardPlace) {
  setTimeout(() => {
    const board = document.querySelector("[data-sheet]");
    const slips = [...(board?.querySelectorAll<HTMLElement>("[data-shift]") ?? [])];
    const from =
      typeof place === "string"
        ? board?.querySelector<HTMLElement>(`[data-board="${place}"]`)
        : slips.find((s) => s.dataset.shift === place.slip);
    (from ?? board?.querySelector<HTMLElement>('[data-board="add"]'))?.focus();
  }, AFTER_RADIX_MS);
}

/**
 * The one sheet that is open. What was opened from the board leads back to it,
 * however it is closed: `behind` says where on the board it began.
 */
type Open = {
  sheet:
    | { kind: "shift"; state: ShiftSheetState }
    | { kind: "check"; values: CheckValues }
    | { kind: "board"; isAgain: boolean }
    | null;
  behind: BoardPlace | null;
};
const CLOSED: Open = { sheet: null, behind: null };

const placeFor = (sheet: Open["sheet"]): BoardPlace =>
  sheet?.kind === "check"
    ? "check"
    : sheet?.kind === "shift" && sheet.state.editing
      ? { slip: sheet.state.editing.id }
      : "add";

/** Another sheet takes the place of the open one. */
const instead =
  (next: Open["sheet"]) =>
  ({ sheet, behind }: Open): Open => ({
    sheet: next,
    behind: sheet?.kind === "board" ? placeFor(next) : sheet && behind,
  });

/** The open sheet closes: to the board, when it came from there. */
const closed = ({ behind }: Open): Open =>
  behind ? { sheet: { kind: "board", isAgain: true }, behind: null } : CLOSED;

export function SheetsProvider({ today, children }: { today: string; children: ReactNode }) {
  const t = useTranslations("Board");
  const f = useFormat();
  const te = useTranslations("Errors");
  const tc = useTranslations("Common");
  const toast = useToast();
  const mutations = useShiftMutations();
  const [open, setOpen] = useState<Open>(CLOSED);
  const { sheet, behind } = open;
  const rememberOpener = useFocusReturn(sheet !== null);
  // The board waits under the sheet that came from it, so Back goes there first.
  useBackEntry(behind !== null);
  const [lastChange, setLastChange] = useState<ShiftChange | null>(null);
  const changed = useCallback(
    (kind: ShiftChange["kind"], shift: Shift) => setLastChange({ kind, shift, at: Date.now() }),
    [],
  );

  // Another screen, by a link in a sheet or the browser's Back: no sheet comes along.
  const path = usePathname();
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setOpen(CLOSED);
  }

  const show = useCallback(
    (next: Open["sheet"]) => {
      rememberOpener();
      setOpen(instead(next));
    },
    [rememberOpener],
  );

  const openShift: Sheets["openShift"] = useCallback(
    ({ shift, date = "", prefill } = {}) => {
      const empty = { jobId: "", branchId: "", breakMinutes: "", note: "" };
      const values = shift
        ? valuesOf(shift)
        : { ...empty, date, start: "17:00", end: "22:00", ...prefill };
      show({ kind: "shift", state: { editing: shift, values } });
    },
    [show],
  );

  const openCheck: Sheets["openCheck"] = useCallback(
    ({ date = "" } = {}) =>
      show({
        kind: "check",
        values: { date, start: "17:00", end: "22:00", breakMinutes: "" },
      }),
    [show],
  );

  const openBoard = useCallback(() => show({ kind: "board", isAgain: false }), [show]);

  const close = useCallback(() => {
    setOpen(closed);
    if (behind) focusOnBoard(behind);
  }, [behind]);

  // Desktop shortcuts (SPEC §13): N = new shift, C = check a shift.
  const isBusy = sheet !== null && sheet.kind !== "board";
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e) || isBusy) return;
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
  }, [openShift, openCheck, isBusy]);

  const whenOf = useCallback(
    (s: Shift) => ({ date: f.date(s.date, "weekday"), start: s.start, end: s.end }),
    [f],
  );

  const save = async (values: ShiftFormValues, editing?: Shift) => {
    close(); // optimistic: the calendar already shows the change
    try {
      const saved = editing
        ? await mutations.update(editing, toInput(values))
        : await mutations.create(toInput(values));
      const kind = editing ? "changed" : "added";
      changed(kind, saved);
      toast({ kind: "success", message: t(kind, whenOf(saved)) });
    } catch (err) {
      const serverError = {
        code: err instanceof ApiError ? err.code : undefined,
        conflicts: overlapConflicts(err) ?? undefined,
      };
      show({ kind: "shift", state: { editing, values, serverError } });
    }
  };

  const removeShift = useCallback(
    async (s: Shift) => {
      close();
      try {
        await mutations.remove(s);
        changed("removed", s);
        toast({
          kind: "success",
          message: t("removed", whenOf(s)),
          action: {
            label: tc("undo"),
            run: () =>
              void mutations
                .create(shiftToInput(s))
                .then((back) => changed("added", back))
                .catch(() => toast({ kind: "error", message: te("undoFailed") })),
          },
        });
      } catch {
        toast({ kind: "error", message: te("deleteFailed") });
      }
    },
    [mutations, toast, t, te, tc, changed, whenOf, close],
  );

  const value = useMemo(
    () => ({ openShift, openCheck, openBoard, removeShift, lastChange }),
    [openShift, openCheck, openBoard, removeShift, lastChange],
  );

  return (
    <SheetsContext.Provider value={value}>
      {children}
      <ShiftSheet
        state={sheet?.kind === "shift" ? sheet.state : null}
        onClose={close}
        onSave={save}
        onDelete={removeShift}
      />
      <BoardSheet
        open={sheet?.kind === "board"}
        onClose={close}
        today={today}
        isAgain={sheet?.kind === "board" && sheet.isAgain}
        added={lastChange?.kind === "added" ? lastChange.shift : null}
        onAdd={() => openShift()}
        onCheck={() => openCheck()}
        onOpenShift={(shift) => openShift({ shift })}
      />
      <CheckSheet
        initial={sheet?.kind === "check" ? sheet.values : null}
        onClose={close}
        onAdd={(values) => openShift({ prefill: { ...values } })}
      />
    </SheetsContext.Provider>
  );
}
