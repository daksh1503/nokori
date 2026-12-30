"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { ApiError } from "@/lib/api";

type Refusal = { field: string | null; message: string };

/**
 * One save at a time and how it went. The API names the field it refuses in its
 * error code ("invalid_color"), so its reason can stand at that field.
 */
export function useSaving() {
  const te = useTranslations("Errors");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const reasonOf = (err: unknown): Refusal => {
    if (!(err instanceof ApiError))
      return { field: null, message: te(err instanceof TypeError ? "network" : "generic") };
    if (err.status >= 500) return { field: null, message: te("server") };
    const field = /^invalid_(\w+)$/.exec(err.code)?.[1] ?? err.code;
    return { field, message: err.message.charAt(0).toUpperCase() + err.message.slice(1) };
  };

  return {
    busy,
    saved,
    /** Runs the work; false when it was refused. */
    async run(work: () => Promise<void>): Promise<boolean> {
      setBusy(true);
      setSaved(false);
      setRefusal(null);
      try {
        await work();
        setSaved(true);
        return true;
      } catch (err) {
        setRefusal(reasonOf(err));
        return false;
      } finally {
        setBusy(false);
      }
    },
    /** Something was typed again: neither "Saved" nor the old reason is true any more. */
    touch() {
      setSaved(false);
      setRefusal(null);
    },
    /** The reason the API gave for this field. */
    at: (field: string) => (refusal?.field === field ? refusal.message : undefined),
    /** The reason when it belongs to none of the fields shown. */
    elsewhere: (...fields: string[]) =>
      refusal && !(refusal.field && fields.includes(refusal.field)) ? refusal.message : undefined,
  };
}

export type Saving = ReturnType<typeof useSaving>;
