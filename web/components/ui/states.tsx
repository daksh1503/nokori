"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Sprite } from "@/components/town/sprite";
import { ApiError } from "@/lib/api";
import { sparrowSprites } from "@/lib/pixel/sprites";

import { Button } from "./button";

const sparrow = () => sparrowSprites()[0];

/**
 * Waiting for the API: the sparrow hops and says "Loading". With children, the
 * page's own waiting picture is shown instead and only the word is announced.
 */
export function Loading({ children }: { children?: ReactNode }) {
  const t = useTranslations("Common");
  return (
    <div role="status" aria-live="polite">
      {children ? (
        <>
          <span className="sr-only">{t("loading")}</span>
          {children}
        </>
      ) : (
        <span className="flex flex-col items-center gap-1 py-6 font-bold">
          <Sprite pic={sparrow} lit className="animate-hop" />
          {t("loading")}
        </span>
      )}
    </div>
  );
}

/** Kept for the old screens; new screens use <Loading />. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

/** What went wrong and the way out. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const t = useTranslations("Errors");
  const offline = error instanceof TypeError; // fetch failed: network
  return (
    <div role="alert" className="panel flex flex-col items-start gap-2">
      <p className="flex items-start gap-2 text-lead font-bold">
        <PixelIcon name="alert" className="text-status-over" />
        <span>{offline ? t("network") : t("loadFailed")}</span>
      </p>
      {error instanceof ApiError && error.status >= 500 ? <p>{t("server")}</p> : null}
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          <PixelIcon name="retry" />
          {t("retry")}
        </Button>
      ) : null}
    </div>
  );
}

/** Nothing here yet: a small drawing, one sentence and one thing to do. */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  /** A small drawing of the thing that is empty. Never the rice ball: that means an hour. */
  icon: ReactNode;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-2 py-6 text-center">
      <span aria-hidden="true">{icon}</span>
      <p className="text-lead font-bold">{title}</p>
      {body ? <p className="max-w-sm text-soft">{body}</p> : null}
      {action}
    </div>
  );
}
