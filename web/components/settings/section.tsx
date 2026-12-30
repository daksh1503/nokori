"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { useReducedMotion } from "@/components/scene";

import { SaveMark, type SaveState } from "./saving";

/** The page's sections, in the order they are shown. Other pages link to these ids. */
export const SECTIONS = [
  "profile",
  "limits",
  "jobs",
  "vacations",
  "appearance",
  "account",
] as const;
export type SectionId = (typeof SECTIONS)[number];

/** Clear of the sticky section bar on phones and tablets. */
export const landing = "scroll-mt-20 lg:scroll-mt-8";

export function Section({
  id,
  title,
  sub,
  action,
  state = "idle",
  children,
}: {
  id: SectionId;
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  /** What this section is saving, shown beside its title. */
  state?: SaveState;
  children?: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={landing}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-baseline gap-3">
          <h2
            id={`${id}-title`}
            tabIndex={-1}
            className="text-2xl font-bold tracking-tight outline-none"
          >
            {title}
          </h2>
          <SaveMark state={state} />
        </div>
        {action}
      </div>
      {sub ? <p className="mt-1 max-w-[62ch] text-pretty text-muted">{sub}</p> : null}
      {children ? <div className="mt-5">{children}</div> : null}
    </section>
  );
}

/**
 * A placeholder exactly as big as what replaces it: the real thing, laid out
 * but hidden, so nothing below it moves when the data arrives.
 */
export function Ghost({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div aria-hidden="true" inert className={`skeleton rounded-3xl ${className}`}>
      <div className="invisible">{children}</div>
    </div>
  );
}

/** The section being read, and a way to go to one. */
function useActiveSection() {
  const [active, setActive] = useState<SectionId>(SECTIONS[0]);
  // After a click the chosen section stays marked, even near the end of the
  // page where it cannot reach the top, until the reader scrolls again.
  const held = useRef(false);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const release = () => {
      held.current = false;
    };
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) visible.add(e.target.id);
          else visible.delete(e.target.id);
        }
        if (held.current) return;
        const first = SECTIONS.find((id) => visible.has(id));
        if (first) setActive(first);
      },
      { rootMargin: "-14% 0px -66% 0px" },
    );
    for (const id of SECTIONS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchmove", release, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchmove", release);
    };
  }, []);

  const go = useCallback((id: SectionId) => {
    held.current = true;
    setActive(id);
  }, []);
  return [active, go] as const;
}

/**
 * Opens the page at the section in the address (/settings#jobs), and stays
 * there while the data arrives, unless the reader has started to scroll.
 */
export function useHashLanding(ready: boolean, onLand: (id: SectionId) => void) {
  const done = useRef(false);
  useEffect(() => {
    const stop = () => {
      done.current = true;
    };
    const events = ["wheel", "touchmove", "keydown", "pointerdown"] as const;
    for (const e of events) window.addEventListener(e, stop, { passive: true });
    return () => {
      for (const e of events) window.removeEventListener(e, stop);
    };
  }, []);
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (done.current || !hash) return;
    const el = document.getElementById(hash);
    if (!el) return;
    el.scrollIntoView({ block: "start" });
    // The time zone is part of "You".
    const id = SECTIONS.find((s) => s === hash) ?? (hash === "timezone" ? "profile" : undefined);
    if (id) onLand(id);
    if (ready) done.current = true;
  }, [ready, onLand]);
}

/**
 * Where you are in Settings: a list beside the page on desktop, a bar that
 * stays at the top on smaller screens.
 */
export function SectionNav({
  titles,
  ready,
}: {
  titles: Record<SectionId, string>;
  ready: boolean;
}) {
  const t = useTranslations("Settings");
  const [active, go] = useActiveSection();
  const bar = useRef<HTMLUListElement>(null);
  const reduced = useReducedMotion();
  useHashLanding(ready, go);

  // Keep the current section in view in the phone bar, without moving the page.
  useEffect(() => {
    const ul = bar.current;
    const chip = ul?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (!ul || !chip || ul.scrollWidth <= ul.clientWidth) return;
    ul.scrollTo?.({
      left: chip.offsetLeft - (ul.clientWidth - chip.offsetWidth) / 2,
      behavior: reduced ? "auto" : "smooth",
    });
  }, [active, reduced]);

  return (
    <nav
      aria-label={t("sectionsNav")}
      className="section-bar z-20 max-lg:sticky max-lg:top-0 max-lg:-mx-4 max-lg:mb-6 max-lg:bg-background/92 max-lg:backdrop-blur-md sm:max-lg:-mx-6"
    >
      <ul
        ref={bar}
        className="relative flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:sticky lg:top-8 lg:block lg:overflow-visible lg:border-l lg:border-border lg:p-0"
      >
        <li
          aria-hidden="true"
          className="absolute top-0 -left-px hidden h-11 w-[3px] rounded-full bg-accent transition-transform duration-200 ease-(--ease-out) lg:block"
          style={{ transform: `translateY(${SECTIONS.indexOf(active) * 100}%)` }}
        />
        {SECTIONS.map((id) => (
          <li key={id} data-id={id} className="shrink-0">
            <a
              href={`#${id}`}
              onClick={() => go(id)}
              aria-current={active === id ? "true" : undefined}
              className="flex min-h-11 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap text-muted transition-colors duration-150 hover:text-foreground aria-[current=true]:bg-foreground aria-[current=true]:text-background lg:rounded-none lg:px-5 lg:text-[15px] lg:aria-[current=true]:bg-transparent lg:aria-[current=true]:text-foreground"
            >
              {titles[id]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
