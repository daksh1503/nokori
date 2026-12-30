"use client";

import { useLocale } from "next-intl";
import { useEffect, useEffectEvent } from "react";

import { useTown } from "@/components/town/town";
import { isAnyLayerOpen, leaveLayers } from "@/lib/use-back-closes";

/** A plain press on a link that leads to another place in the app. */
function linkToPlace(e: MouseEvent): HTMLAnchorElement | null {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
  const isHere = link?.getAttribute("href")?.startsWith("#");
  return link && !link.target && !isHere && link.origin === window.location.origin ? link : null;
}

/** "/en/calendar/?fix=2027-01-04" is "/calendar?fix=2027-01-04" for the town. */
function placeOf(link: HTMLAnchorElement, locale: string): string {
  const path = link.pathname.replace(new RegExp(`^/${locale}(?=/|$)`), "").replace(/\/$/, "");
  return (path || "/") + link.search + link.hash;
}

/**
 * A link in a sheet leaves from the page under it: the sheets close first, or
 * ask, and take their entries in the history along. Then the student goes.
 */
export function useLinksCloseLayers(): void {
  const town = useTown();
  const locale = useLocale();
  const onClick = useEffectEvent((e: MouseEvent) => {
    const link = isAnyLayerOpen() ? linkToPlace(e) : null;
    if (!link) return;
    e.preventDefault();
    e.stopPropagation();
    const place = placeOf(link, locale);
    leaveLayers(() => town.go(place));
  });
  useEffect(() => {
    const listen = (e: MouseEvent) => onClick(e);
    window.addEventListener("click", listen, true);
    return () => window.removeEventListener("click", listen, true);
  }, []);
}
