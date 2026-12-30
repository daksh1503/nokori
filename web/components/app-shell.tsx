"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";

import { DemoBar } from "@/components/frame/demo-bar";
import { CheckingSession, SessionDown } from "@/components/frame/session-screens";
import { useLinksCloseLayers } from "@/components/frame/use-links-close-layers";
import { UserContext, useToday, useUser } from "@/components/frame/user";
import { SheetsProvider } from "@/components/sheets";
import { focusHeading } from "@/components/town/town";
import { useRouter } from "@/i18n/navigation";
import { useEndSession, useSession } from "@/lib/session";
import { afterLayers } from "@/lib/use-back-closes";
import { useRefreshOnReturn } from "@/lib/use-return";

export { SignOutButton } from "@/components/frame/sign-out-button";
export { useToday, useUser } from "@/components/frame/user";

/** Renders children only for a signed-in user; otherwise goes to the landing page. */
export function AuthGate({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const endSession = useEndSession();

  const isOver = session.status === "signedOut";
  const was = isOver ? session.was : undefined;
  useEffect(() => {
    if (!isOver) return;
    endSession(was);
    afterLayers(() => router.replace("/"));
  }, [isOver, was, endSession, router]);

  // While it tries again, the error stays on the screen instead of flashing away.
  const [failed, setFailed] = useState<unknown>(null);
  const failure =
    session.status === "error" ? session.error : session.status === "loading" ? failed : null;
  if (failure !== failed) setFailed(failure);

  // The key that was pressed goes away with its screen, so the focus moves to the new one.
  const [isRetried, setRetried] = useState(false);
  const isIn = session.status === "signedIn";
  useEffect(() => {
    if (isIn && isRetried) return focusHeading();
  }, [isIn, isRetried]);
  const retry = () => {
    if (session.status !== "error" && session.status !== "loading") return;
    setRetried(true);
    session.retry();
  };

  if (isIn) return <UserContext.Provider value={session.user}>{children}</UserContext.Provider>;
  if (failure) {
    return <SessionDown error={failure} retrying={session.status === "loading"} onRetry={retry} />;
  }
  return <CheckingSession onRetry={retry} />;
}

/** The frame of the signed-in app. The screen inside gets the whole window. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <ShellInner>{children}</ShellInner>
    </AuthGate>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const t = useTranslations("Nav");
  const user = useUser();
  useLinksCloseLayers();
  useRefreshOnReturn();
  return (
    <SheetsProvider today={useToday()}>
      <a
        href="#main"
        className="btn sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3! focus:pt-0.5! focus:pb-1.5!"
      >
        {t("skipToContent")}
      </a>
      {user.isDemo ? <DemoBar /> : null}
      <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col">
        {children}
      </main>
    </SheetsProvider>
  );
}
