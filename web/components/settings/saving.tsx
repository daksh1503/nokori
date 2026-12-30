"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api";
import { useCache } from "@/lib/query";

export type SaveState = "idle" | "saving" | "saved";

/**
 * The one way Settings saves (SPEC §12.13): the page already shows the new
 * value, `request` sends it, and if that fails `restore` puts the old value
 * back (false if there was nothing to put back) and a message says so. Resolves to whether it was saved.
 */
export function useSave() {
  const t = useTranslations("Settings");
  const te = useTranslations("Errors");
  const toast = useToast();
  const [state, setState] = useState<SaveState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const save = useCallback(
    async (request: () => Promise<unknown>, restore: () => boolean): Promise<boolean> => {
      const run = ++latest.current;
      clearTimeout(timer.current);
      setState("saving");
      try {
        await request();
        if (run === latest.current) {
          setState("saved");
          timer.current = setTimeout(() => setState("idle"), 2600);
        }
        return true;
      } catch (err) {
        const restored = restore();
        if (run === latest.current) setState("idle");
        // Already changed again: the newer value is the one that counts.
        if (!restored) return false;
        toast({
          kind: "error",
          message: t("saveRestored", {
            message:
              err instanceof ApiError
                ? err.message
                : err instanceof TypeError // fetch failed: no connection
                  ? te("network")
                  : te("generic"),
          }),
        });
        return false;
      }
    },
    [t, te, toast],
  );
  return [state, save] as const;
}

/**
 * Saves single fields of one cached record. Changes go one after the other,
 * each on top of what the server last confirmed, so replies can't cross. A
 * failed change puts back only its own field, and only if nothing newer has
 * been entered there since. `send` resolves to the server's record.
 */
export function useSaveFields<T extends object>(
  key: string,
  send: (next: T, patch: Partial<T>) => Promise<Partial<T>>,
) {
  const cache = useCache();
  const [state, save] = useSave();
  const confirmed = useRef<T>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const newest = useRef(new Map<keyof T, number>());
  const count = useRef(0);

  const change = useCallback(
    async (patch: Partial<T>): Promise<boolean> => {
      const fields = Object.keys(patch) as (keyof T)[];
      const mine = ++count.current;
      for (const k of fields) newest.current.set(k, mine);
      cache.update<T>(key, (v) => {
        confirmed.current ??= v;
        return { ...v, ...patch };
      });
      /** Shows what the server holds, for the fields nobody has changed since. */
      const settle = () => {
        const held = confirmed.current;
        const mineStill = fields.filter((k) => newest.current.get(k) === mine);
        if (!held || !mineStill.length) return false;
        const known = Object.fromEntries(mineStill.map((k) => [k, held[k]]));
        cache.update<T>(key, (v) => ({ ...v, ...known }));
        return true;
      };
      waiting.current++;
      const request = queue.current.then(async () => {
        const reply = await send({ ...confirmed.current!, ...patch }, patch);
        confirmed.current = { ...confirmed.current!, ...reply };
      });
      queue.current = request.catch(() => undefined);
      const ok = await save(() => request, settle);
      if (ok) settle();
      if (--waiting.current === 0) confirmed.current = undefined;
      return ok;
    },
    [cache, key, save, send],
  );
  return [state, change] as const;
}

/**
 * For a form in a sheet that may be closed while it is still saving. `done`
 * runs only while the form is on screen, so it never closes another sheet;
 * `failed` shows the error in the form, or as a message once the form is gone.
 */
export function useFormOutcome(setError: (message: string) => void) {
  const te = useTranslations("Errors");
  const toast = useToast();
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const done = (run: () => void) => {
    if (here.current) run();
  };
  const failed = (message: string) => {
    if (here.current) setError(message);
    else toast({ kind: "error", message: te("saveFailed", { message }) });
  };
  /** Whether the form is still on screen. */
  const isHere = () => here.current;
  return { done, failed, isHere };
}

/** Said in a form that stays open because words were typed while it was being saved. */
export function NotSavedYet() {
  const t = useTranslations("Settings");
  return (
    <p role="status" className="rounded-xl bg-caution-soft p-3 text-sm">
      <strong className="font-semibold text-caution">{t("notSavedYet")}</strong>{" "}
      {t("notSavedYetBody")}
    </p>
  );
}

/** "Saved", beside a section's title. The row it sits in never changes size. */
export function SaveMark({ state }: { state: SaveState }) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  return (
    <span role="status" className="text-sm font-semibold whitespace-nowrap">
      {state === "saving" ? <span className="text-muted">{tc("saving")}</span> : null}
      {state === "saved" ? (
        <span className="animate-fade inline-flex items-center gap-1 text-accent-strong">
          <Check className="size-4" strokeWidth={3} aria-hidden="true" />
          {t("saved")}
        </span>
      ) : null}
    </span>
  );
}
