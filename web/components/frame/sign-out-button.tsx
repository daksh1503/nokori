"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api";
import { useErrorWords } from "@/lib/error-words";
import { useApi, useCache } from "@/lib/query";
import { clearPreferences } from "@/lib/storage";
import { afterLayers } from "@/lib/use-back-closes";

const isOverAlready = (error: unknown) => error instanceof ApiError && error.status === 401;

export function SignOutButton({
  className = "",
  label,
}: {
  className?: string;
  label?: ReactNode;
}) {
  const t = useTranslations("Nav");
  const te = useTranslations("Errors");
  const errorWords = useErrorWords();
  const toast = useToast();
  const api = useApi();
  const cache = useCache();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const leave = async () => {
    setBusy(true);
    try {
      await api.logout();
    } catch (error) {
      if (!isOverAlready(error)) {
        setBusy(false);
        toast({
          kind: "error",
          message: `${t("signOutFailed")} ${errorWords(error)}`,
          action: { label: te("retry"), run: () => void leave() },
        });
        return;
      }
    }
    clearPreferences();
    cache.clear();
    // The box this stands in closes now, and takes its entry in the history along first.
    afterLayers(() => router.replace("/"));
  };

  return (
    <Button
      variant="ghost"
      className={className}
      busy={busy ? t("signingOut") : undefined}
      onClick={() => void leave()}
    >
      {label ?? t("signOut")}
    </Button>
  );
}
