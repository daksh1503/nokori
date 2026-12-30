"use client";

import { useState } from "react";

import { ApiError } from "@/lib/api";
import { useErrorWords } from "@/lib/error-words";

type Refusal = { field: string | null; message: string };

/**
 * One save at a time and how it went. The API names the field it refuses in its
 * error code ("invalid_color"), so the reason can stand at that field.
 */
export function useSaving() {
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const words = useErrorWords();
  const reasonOf = (err: unknown): Refusal => {
    const code = err instanceof ApiError && err.status < 500 ? err.code : null;
    return { field: code && (/^invalid_(\w+)$/.exec(code)?.[1] ?? code), message: words(err) };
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
