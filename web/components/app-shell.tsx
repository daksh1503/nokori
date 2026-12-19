"use client";

import {
  CalendarDays,
  FlaskConical,
  Home,
  LogOut,
  Plus,
  Settings,
  ShieldQuestion,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { Logo } from "@/components/logo";
import { SheetsProvider, useSheets } from "@/components/sheets";
import { ThemeSwitch } from "@/components/theme-switch";
import { Button } from "@/components/ui/button";
import { ErrorState, Loading, Skeleton } from "@/components/ui/states";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import type { User } from "@/lib/api";
import { todayIn } from "@/lib/dates";
import { useSession, useSignOut } from "@/lib/session";

const UserContext = createContext<User | null>(null);

/** The signed-in user (only inside <AuthGate>). */
export function useUser(): User {
  const u = useContext(UserContext);
  if (!u) throw new Error("useUser: outside <AuthGate>");
  return u;
}

/** Today's date in the user's time zone. */
export function useToday(): string {
  return todayIn(useUser().timezone);
}

/** Renders children only for a signed-in user; otherwise goes to the landing page. */
export function AuthGate({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const t = useTranslations("Auth");

  useEffect(() => {
    if (session.status === "signedOut") router.replace("/");
  }, [session.status, router]);

  if (session.status === "signedIn") {
    return <UserContext.Provider value={session.user}>{children}</UserContext.Provider>;
  }
  if (session.status === "error") {
    return (
      <main className="mx-auto w-full max-w-md p-6">
        <ErrorState error={session.error} onRetry={session.retry} />
      </main>
    );
  }
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-6">
      <Loading>
        <p className="sr-only">{t("checking")}</p>
        <Skeleton className="h-10 w-40" />
        <Skeleton className="mt-4 h-64" />
        <Skeleton className="mt-4 h-32" />
      </Loading>
    </main>
  );
}

const nav = [
  { href: "/home", key: "home", Icon: Home },
  { href: "/calendar", key: "calendar", Icon: CalendarDays },
  { href: "/settings", key: "settings", Icon: Settings },
] as const;

function useActive() {
  const path = usePathname();
  return (href: string) => path === href || path.startsWith(`${href}/`);
}

function SignOutButton({ className = "", label }: { className?: string; label?: ReactNode }) {
  const t = useTranslations("Nav");
  const signOut = useSignOut();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await signOut().catch(() => undefined);
        router.replace("/");
      }}
    >
      <LogOut className="size-4" aria-hidden="true" />
      {busy ? t("signingOut") : (label ?? t("signOut"))}
    </Button>
  );
}

export { SignOutButton };

function DemoBanner() {
  const t = useTranslations("Demo");
  return (
    <div className="flex items-center justify-center gap-2 border-b border-border bg-surface px-4 py-1.5 text-sm text-foreground">
      <FlaskConical className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{t("banner")}</span>
      <SignOutButton
        className="min-h-9! px-2! text-foreground! underline underline-offset-2 hover:bg-card!"
        label={t("leave")}
      />
    </div>
  );
}

function Sidebar() {
  const t = useTranslations("Nav");
  const active = useActive();
  const sheets = useSheets();
  const user = useUser();
  return (
    <aside className="sticky top-0 flex h-dvh w-72 flex-col gap-6 overflow-y-auto px-4 py-6">
      <Link href="/home" className="rounded-lg px-2 text-accent-strong">
        <Logo />
      </Link>
      <div className="grid gap-2">
        <Button size="lg" onClick={() => sheets.openShift()} className="justify-center">
          <Plus className="size-5" aria-hidden="true" />
          {t("addShift")}
          <kbd className="ml-auto rounded border border-white/30 px-1.5 text-xs font-normal opacity-80">
            {t("shortcutNew")}
          </kbd>
        </Button>
        <Button variant="secondary" className="text-left" onClick={() => sheets.openCheck()}>
          <ShieldQuestion className="size-4" aria-hidden="true" />
          {t("checkShift")}
          <kbd className="ml-auto rounded border border-border px-1.5 text-xs font-normal text-muted">
            {t("shortcutCheck")}
          </kbd>
        </Button>
      </div>
      <nav aria-label={t("label")} className="grid gap-1">
        {nav.map(({ href, key, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={active(href) ? "page" : undefined}
            className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium text-muted hover:bg-surface hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-card"
          >
            <Icon className="size-5" aria-hidden="true" />
            {t(key)}
          </Link>
        ))}
      </nav>
      <div className="mt-auto grid gap-1 border-t border-border pt-4">
        <div className="mb-2">
          <ThemeSwitch compact />
        </div>
        <p className="truncate px-3 text-sm font-medium">{user.displayName}</p>
        <SignOutButton className="justify-start text-muted" />
      </div>
    </aside>
  );
}

function MobileBar() {
  const t = useTranslations("Nav");
  const active = useActive();
  const sheets = useSheets();
  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4 items-center">
        {nav.slice(0, 2).map(({ href, key, Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={active(href) ? "page" : undefined}
              className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted aria-[current=page]:text-accent-strong"
            >
              <Icon className="size-6" aria-hidden="true" />
              {t(key)}
            </Link>
          </li>
        ))}
        <li className="flex justify-center">
          <button
            type="button"
            onClick={() => sheets.openShift()}
            className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium text-accent-strong"
          >
            <span className="flex size-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground shadow-card">
              <Plus className="size-6" aria-hidden="true" />
            </span>
            {t("addShift")}
          </button>
        </li>
        <li>
          <Link
            href="/settings"
            aria-current={active("/settings") ? "page" : undefined}
            className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted aria-[current=page]:text-accent-strong"
          >
            <Settings className="size-6" aria-hidden="true" />
            {t("settings")}
          </Link>
        </li>
      </ul>
    </nav>
  );
}

function MobileHeader() {
  const t = useTranslations("Nav");
  const sheets = useSheets();
  return (
    <header className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-background/90 px-4 py-2 backdrop-blur lg:hidden">
      <Link href="/home" className="rounded-lg text-accent-strong">
        <Logo />
      </Link>
      <Button
        variant="secondary"
        onClick={() => sheets.openCheck()}
        aria-label={t("checkShift")}
        className="px-3"
      >
        <ShieldQuestion className="size-5" aria-hidden="true" />
      </Button>
    </header>
  );
}

/** The signed-in app frame: sidebar on desktop, header and tab bar on phones. */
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
  return (
    <SheetsProvider today={todayIn(user.timezone)}>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-card p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t("skipToContent")}
      </a>
      <div className="flex min-h-dvh flex-1">
        <div className="hidden shrink-0 border-r border-border lg:block">
          <Sidebar />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Inside the content column, so the full-height sidebar is never
              pushed below the bottom of the screen. */}
          {user.isDemo ? <DemoBanner /> : null}
          <MobileHeader />
          <main
            id="main"
            className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 sm:px-6 lg:px-10 lg:pt-10 lg:pb-12"
          >
            {children}
          </main>
        </div>
      </div>
      <MobileBar />
    </SheetsProvider>
  );
}

/** A page title row with an optional action. */
export function PageHeader({
  title,
  sub,
  action,
}: {
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {sub ? <p className="mt-1 text-muted">{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}
