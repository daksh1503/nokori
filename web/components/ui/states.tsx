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
      className="flex flex-col items-start gap-3 rounded-2xl border border-over/30 bg-over-soft p-4 text-sm"
    >
      <p className="flex items-center gap-2 font-semibold text-over">
        <AlertTriangle className="size-4" aria-hidden="true" />
        {offline ? t("network") : t("loadFailed")}
      </p>
      {error instanceof ApiError && error.status >= 500 ? <p>{t("server")}</p> : null}
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          <RotateCw className="size-4" aria-hidden="true" />
          {t("retry")}
        </Button>
      ) : null}
    </div>
  );
}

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
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-8 text-center">
      <span
        className="flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent"
        aria-hidden="true"
      >
        {icon}
      </span>
      <p className="font-semibold">{title}</p>
      {body ? <p className="max-w-sm text-sm text-muted">{body}</p> : null}
      {action}
    </div>
  );
}
