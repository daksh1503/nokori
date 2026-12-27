"use client";

import { AlertTriangle, RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { ApiError } from "@/lib/api";

import { Button } from "./button";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-xl ${className}`} aria-hidden="true" />;
}

/** A labelled loading region: screen readers hear "Loading", sighted users see shimmer. */
export function Loading({ children }: { children: ReactNode }) {
  const t = useTranslations("Common");
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">{t("loading")}</span>
      {children}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useTranslations("Errors");
  const offline = error instanceof TypeError; // fetch failed: network
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-3xl bg-over-soft p-5 text-sm"
    >
      <span
        className="grid size-11 shrink-0 place-items-center rounded-2xl bg-over/12 text-over"
        aria-hidden="true"
      >
        <AlertTriangle className="size-5" />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-base font-semibold">{offline ? t("network") : t("loadFailed")}</p>
        {error instanceof ApiError && error.status >= 500 ? (
          <p className="mt-0.5 text-muted">{t("server")}</p>
        ) : null}
      </div>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          <RotateCw className="size-4" aria-hidden="true" />
          {t("retry")}
        </Button>
      ) : null}
    </div>
  );
}

/** Nothing here yet: an empty day, and what to do about it. */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-card px-5 py-9 text-center dark:ring-1 dark:ring-border">
      <span
        className="relative mb-5 grid h-12 w-full max-w-64 place-items-center rounded-xl bg-(image:--strip-x)"
        aria-hidden="true"
      >
        <span className="grid size-14 place-items-center rounded-2xl bg-accent text-accent-foreground shadow-card">
          {icon}
        </span>
      </span>
      <p className="text-lg font-bold tracking-[-0.01em]">{title}</p>
      {body ? <p className="mt-1 max-w-sm text-sm text-pretty text-muted">{body}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
