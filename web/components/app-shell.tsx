"use client";

import { CalendarDays, Home, LogOut, Plus, Settings, ShieldQuestion } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  ViewTransition,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import { Logo, LogoMark } from "@/components/logo";
import { SheetsProvider, useSheets } from "@/components/sheets";
import { Sky } from "@/components/sky";
import { ThemeSwitch } from "@/components/theme-switch";
import { Button, buttonClass } from "@/components/ui/button";
import { gutter } from "@/components/ui/gutter";
import { ErrorState, Loading } from "@/components/ui/states";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import type { User } from "@/lib/api";
import { useClock } from "@/lib/clock";
import { todayIn } from "@/lib/dates";
import { landOnNewPage } from "@/lib/focus";
import { useFormat } from "@/lib/format";
import { useLoadAhead } from "@/lib/load-ahead";
import { useRefreshOnReturn } from "@/lib/query";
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
  const { timezone } = useUser();
  return todayIn(timezone, new Date(useClock(timezone).now));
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
  // The frame's own colours, so signing in never flashes from light to dark.
  return (
    <main className="app min-h-dvh flex-1 bg-background">
      <Loading>
        <p className="sr-only">{t("checking")}</p>
        <div className="h-[260px] bg-deck" />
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

/**
 * Opening a page from the menu. With a mouse it opens on the press, not the
 * release: the tenth of a second in between is enough to get the page ready.
 * Letting go anywhere else goes back, so a press can still be called off
 * (WCAG 2.5.2). A finger only opens on release, as it may be starting a swipe,
 * but the highlight answers every press at once.
 */
function useAim() {
  const active = useActive();
  const router = useRouter();
  const path = usePathname();
  const at = nav.findIndex(({ href }) => active(href));
  // Remembers where it was pressed from, so arriving anywhere ends it.
  const [press, setPress] = useState<{ from: number; to: number; sure: boolean } | null>(null);
  /** The page already opened by a press whose click is still to come. */
  const opened = useRef<number | null>(null);
  const plain = (e: MouseEvent) =>
    e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  const undo = () => setPress((p) => (p?.sure ? p : null));

  const open = (link: Element, to: number) => {
    const back = path + window.location.search;
    opened.current = to;
    router.push(nav[to]!.href);
    const end = (e: Event) => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (e.type === "pointerup" && link.contains(e.target as Node)) return;
      opened.current = null;
      setPress(null);
      router.replace(back);
    };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  const aim = (to: number) => ({
    draggable: false,
    onPointerDown: (e: PointerEvent) => {
      if (!plain(e)) return;
      const now = e.pointerType === "mouse" && to !== at;
      setPress({ from: at, to, sure: now });
      if (now) open(e.currentTarget, to);
    },
    onClick: (e: MouseEvent) => {
      if (opened.current === to) e.preventDefault();
      else setPress(plain(e) ? { from: at, to, sure: true } : null);
      opened.current = null;
    },
    onPointerLeave: undo,
    onPointerCancel: undo,
  });
  return { active, aim, shown: press && press.from === at ? press.to : at };
}

function useLeave() {
  const signOut = useSignOut();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const leave = async () => {
    setBusy(true);
    await signOut().catch(() => undefined);
    router.replace("/");
  };
  return { busy, leave };
}

function SignOutButton({ className = "", label }: { className?: string; label?: ReactNode }) {
  const t = useTranslations("Nav");
  const { busy, leave } = useLeave();
  return (
    <Button variant="ghost" className={className} disabled={busy} onClick={() => void leave()}>
      <LogOut className="size-4" aria-hidden="true" />
      {busy ? t("signingOut") : (label ?? t("signOut"))}
    </Button>
  );
}

export { SignOutButton };

/** One line on the sky: this is a demo, and the way out. */
function DemoLine() {
  const t = useTranslations("Demo");
  const { busy, leave } = useLeave();
  return (
    <div className="relative flex min-h-9 items-center justify-center gap-x-3 bg-black/15 px-4 text-xs text-deck-muted sm:text-sm dark:bg-black/30">
      <span>{t("banner")}</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => void leave()}
        className="-my-1 inline-flex min-h-11 items-center px-1 font-semibold whitespace-nowrap text-white underline decoration-white/40 underline-offset-4 hover:decoration-white focus-visible:outline-white"
      >
        {t("leave")}
      </button>
    </div>
  );
}

const railItem =
  "relative z-10 flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-2xl text-xs font-medium text-rail-muted transition-colors duration-150 hover:text-rail-ink focus-visible:outline-rail-ink aria-[current=page]:text-rail-ink";

/** The desktop rail: dark at night, white in light mode. */
function Rail() {
  const t = useTranslations("Nav");
  const { active, aim, shown } = useAim();
  const { busy, leave } = useLeave();
  return (
    <aside className="z-30 hidden w-24 shrink-0 border-r border-rail-line bg-rail text-rail-ink forced-color-adjust-none lg:block">
      <div className="sticky top-0 flex h-dvh flex-col items-stretch gap-6 overflow-y-auto px-3 py-5">
        <Link
          href="/home"
          className="mx-auto grid size-12 place-items-center rounded-2xl text-rail-mark focus-visible:outline-rail-ink"
        >
          <LogoMark className="size-8" />
          <span className="sr-only">{t("logoHome")}</span>
        </Link>
        <nav aria-label={t("label")} className="relative grid auto-rows-fr gap-1.5">
          {/* One highlight behind the icons, sliding to the page you open. */}
          <span
            aria-hidden="true"
            style={{ transform: `translateY(calc(${Math.max(shown, 0)} * (100% + 0.375rem)))` }}
            className={`absolute inset-x-0 top-0 h-[calc((100%-0.75rem)/3)] rounded-2xl bg-rail-active transition-[transform,opacity] duration-200 ease-(--ease-out) ${shown < 0 ? "opacity-0" : ""}`}
          />
          {nav.map(({ href, key, Icon }, i) => (
            <Link
              key={href}
              href={href}
              {...aim(i)}
              aria-current={active(href) ? "page" : undefined}
              className={railItem}
            >
              <Icon className="size-[22px]" aria-hidden="true" />
              {t(key)}
            </Link>
          ))}
        </nav>
        <div className="mt-auto grid gap-3">
          <div className="mx-auto w-[52px]">
            <ThemeSwitch rail />
          </div>
          <button type="button" disabled={busy} onClick={() => void leave()} className={railItem}>
            <LogOut className="size-5" aria-hidden="true" />
            {busy ? t("signingOut") : t("signOut")}
          </button>
        </div>
      </div>
    </aside>
  );
}

/** The phone dock: the rail, laid along the bottom. */
function Dock() {
  const t = useTranslations("Nav");
  const { active, aim, shown } = useAim();
  const sheets = useSheets();
  const item =
    "relative flex min-h-[60px] w-full flex-col items-center justify-center gap-1 rounded-2xl text-[min(0.75rem,3.6vw)] font-medium text-rail-muted transition-colors duration-150 focus-visible:outline-rail-ink aria-[current=page]:text-rail-ink";
  const link = ({ href, key, Icon }: (typeof nav)[number], i: number) => (
    <li key={href}>
      <Link
        href={href}
        {...aim(i)}
        aria-current={active(href) ? "page" : undefined}
        className={item}
      >
        <Icon className="size-[22px]" aria-hidden="true" />
        {t(key)}
        <span
          aria-hidden="true"
          className={`absolute top-1 h-[3px] w-5 rounded-full bg-rail-mark transition-opacity duration-150 ${shown === i ? "opacity-100" : "opacity-0"}`}
        />
      </Link>
    </li>
  );
  return (
    <nav
      data-vt="dock"
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-rail-line bg-rail px-2 pb-[env(safe-area-inset-bottom)] text-rail-ink forced-color-adjust-none lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4 items-center">
        {nav.slice(0, 2).map((x, i) => link(x, i))}
        <li>
          <button
            type="button"
            onClick={() => sheets.openShift()}
            className={`${item} text-rail-ink!`}
          >
            <span className="grid h-7 w-11 place-items-center rounded-full bg-deck-ok text-deck">
              <Plus className="size-5" strokeWidth={2.5} aria-hidden="true" />
            </span>
            {t("addShift")}
          </button>
        </li>
        {link(nav[2], 2)}
      </ul>
    </nav>
  );
}

/** Date, clock and the two actions people come for, on the sky. */
function TopBar() {
  const t = useTranslations("Nav");
  const f = useFormat();
  const sheets = useSheets();
  const today = useToday();
  const clock = useClock(useUser().timezone);
  const kbd =
    "ml-1 hidden min-w-6 rounded-md px-1.5 py-0.5 text-center text-xs font-medium xl:inline-block";
  return (
    <div className="relative flex min-h-16 flex-wrap items-center gap-x-3 lg:min-h-20">
      <Link
        href="/home"
        className="flex min-h-11 items-center rounded-lg text-white focus-visible:outline-white lg:hidden"
      >
        <Logo />
      </Link>
      <p className="ml-auto flex items-baseline gap-2.5 text-sm text-deck-muted lg:ml-0">
        <time dateTime={`${today}T${clock.time}`} className="flex items-baseline gap-2.5">
          <span className="text-base font-semibold text-white tabular-nums lg:text-lg">
            {clock.time}
          </span>
          <span className="hidden sm:inline">{f.date(today, "long")}</span>
        </time>
        <span lang="ja" aria-hidden="true" className="hidden sm:inline">
          {f.kanji(today)}
        </span>
      </p>
      <div className="flex items-center gap-2 lg:ml-auto">
        <button
          type="button"
          onClick={() => sheets.openCheck()}
          className={buttonClass("skyGhost", "md", "max-lg:size-11 max-lg:px-0")}
        >
          <ShieldQuestion className="size-[18px]" aria-hidden="true" />
          <span className="max-lg:sr-only">{t("checkShift")}</span>
          <kbd className={`${kbd} bg-white/15`}>{t("shortcutCheck")}</kbd>
        </button>
        <button
          type="button"
          onClick={() => sheets.openShift()}
          className={buttonClass("sky", "md", "max-lg:hidden")}
        >
          <Plus className="size-[18px]" strokeWidth={2.5} aria-hidden="true" />
          {t("addShift")}
          <kbd className={`${kbd} bg-deck/10`}>{t("shortcutNew")}</kbd>
        </button>
      </div>
    </div>
  );
}

/**
 * The sky part of a page, fading in over the one before it. It must be the
 * outermost thing in PageSky: React only animates a new page
 * from there, and whatever is left out stays hidden until the fade is over.
 */
function Screen({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="screen" exit="screen" default="none">
      {children}
    </ViewTransition>
  );
}

/**
 * What is written on a part of the page. Named after the page, so that on a
 * page change the old words leave before the new ones arrive, instead of both
 * being readable on top of each other.
 */
function Words({ part, children }: { part: "sky" | "body"; children: ReactNode }) {
  const page = usePathname().replace(/\W/g, "");
  return (
    <div data-vt="words" data-part={part} style={{ viewTransitionName: `words-${part}-${page}` }}>
      {children}
    </div>
  );
}

/**
 * The top of a page, on the sky (SPEC §9.1): the bar with the clock and
 * actions, then whatever the page puts under it, in white ink. As tall as
 * its content; <PageBody> overlaps its lower edge.
 */
export function PageSky({ children }: { children: ReactNode }) {
  const user = useUser();
  const { minute } = useClock(user.timezone);
  return (
    <Screen>
      <div className="relative isolate overflow-x-clip pb-7 text-deck-ink forced-color-adjust-none">
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <Sky minute={minute} className="relative size-full" />
        </div>
        {user.isDemo ? <DemoLine /> : null}
        <div className={gutter}>
          <TopBar />
          <Words part="sky">{children}</Words>
        </div>
      </div>
    </Screen>
  );
}

/**
 * The page's sheet: overlaps the sky with a rounded top edge. That edge is the
 * horizon: on a page change it glides to its new height, lit for a moment.
 */
export function PageBody({ children }: { children: ReactNode }) {
  return (
    <div
      data-vt="sheet"
      className="relative -mt-7 flex-1 rounded-t-[28px] bg-background pt-6 pb-32 sm:pt-8 lg:pb-14"
    >
      <span aria-hidden="true" className="horizon-light" />
      <div className={gutter}>
        <Words part="body">{children}</Words>
      </div>
    </div>
  );
}

/** A page title on the sky, with an optional line under it and an action. */
export function PageTitle({
  title,
  sub,
  action,
}: {
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-2 pb-8 lg:pt-4 lg:pb-10">
      <div className="min-w-0">
        <h1 className="text-4xl leading-none font-extrabold tracking-[-0.03em] sm:text-5xl">
          {title}
        </h1>
        {sub ? <div className="mt-3 text-deck-muted">{sub}</div> : null}
      </div>
      {action}
    </div>
  );
}

/** The signed-in app frame: the rail on desktop, the dock on phones. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <ShellInner>{children}</ShellInner>
    </AuthGate>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const t = useTranslations("Nav");
  useRefreshOnReturn(["status", "calendar", "shifts"]);
  const today = useToday();
  useLoadAhead(today);
  // A link inside a page goes away with it. Carry on from the new page's title
  // instead of the top of the document; the rail and dock keep their focus.
  const path = usePathname();
  const shown = useRef(path);
  // Which way the new page lies in the navigation: its words come from there.
  const place = nav.findIndex(({ href }) => path.startsWith(href));
  const from = useRef(place);
  useLayoutEffect(() => {
    if (from.current === place) return;
    document.documentElement.dataset.way = place > from.current ? "on" : "back";
    from.current = place;
  }, [place]);
  useEffect(() => {
    if (shown.current === path) return;
    shown.current = path;
    const at = document.activeElement;
    if (!at || at === document.body) return landOnNewPage();
  }, [path]);
  return (
    <SheetsProvider today={today} timeZone={useUser().timezone}>
      <div className="app flex min-h-dvh flex-1 bg-background text-foreground">
        <a
          href="#main"
          className="sr-only z-50 rounded-lg bg-card p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          {t("skipToContent")}
        </a>
        <Rail />
        <main id="main" className="flex min-w-0 flex-1 flex-col">
          {children}
        </main>
        <Dock />
      </div>
    </SheetsProvider>
  );
}
