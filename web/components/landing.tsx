"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { SessionEnded } from "@/components/frame/session-ended";
import { GoogleSignIn } from "@/components/google-sign-in";
import { Ending } from "@/components/landing/ending";
import { Lunch } from "@/components/landing/lunch";
import { Manager } from "@/components/landing/manager";
import { Rule } from "@/components/landing/rule";
import { Street } from "@/components/landing/street";
import { useStart, type Start } from "@/components/landing/use-start";
import { townCanWrite } from "@/components/town/town-text";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";

/** The way in for visitors. `logo` is the drawn name, made on the server. */
export function Landing({ logo }: { logo?: ReactNode }) {
  const t = useTranslations("Landing");
  const start = useStart();
  return (
    <>
      <main id="main">
        <Street title={<Title logo={logo} />}>
          <Panel className="flex flex-col gap-2 min-[1000px]:gap-4">
            <SessionEnded />
            <p className="font-bold text-pretty min-[1000px]:text-lead">{t("intro")}</p>
            <WaysIn start={start} />
          </Panel>
        </Street>
        <Rule />
        <Lunch />
        <Manager />
        <Ending>
          <WaysIn start={start} isSecond />
        </Ending>
      </main>
    </>
  );
}

function Title({ logo }: { logo: ReactNode }) {
  const t = useTranslations("Landing");
  const tc = useTranslations("Common");
  const headline = t("headline");
  return (
    <header className="flex flex-col items-center gap-[var(--u)] px-2 pt-[calc(var(--u)*2)] text-center min-[1000px]:items-start min-[1000px]:gap-[calc(var(--u)*3)] min-[1000px]:pt-[calc(var(--u)*5)] min-[1000px]:pl-[calc(var(--u)*8)] min-[1000px]:text-left">
      <span className="sr-only">{tc("appName")}</span>
      {logo}
      <h1
        className={`text-balance text-ink rim ${
          townCanWrite(headline, "small")
            ? "town-sm min-[640px]:town min-[1000px]:text-[length:max(48px,calc(var(--u)*16))]/[1.06] [@media(min-width:1000px)_and_(min-height:780px)]:text-[length:calc(var(--u)*24)]/[calc(var(--u)*25)] [@media(min-width:1440px)_and_(min-height:780px)]:town-2x"
            : "town-sm-read min-[640px]:town-read min-[1000px]:town-2x-read"
        }`}
      >
        {headline}
      </h1>
    </header>
  );
}

/** `isSecond`: the same buttons once more, so an error there is not read out twice. */
function WaysIn({ start, isSecond = false }: { start: Start; isSecond?: boolean }) {
  const t = useTranslations("Auth");
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="lg"
          className="flex-1"
          disabled={start.busy === "google"}
          busy={start.busy === "demo" ? t("startingDemo") : undefined}
          onClick={start.demo}
        >
          {t("tryDemo")}
        </Button>
        <GoogleSignIn onToken={start.google} busy={start.busy === "google"} />
      </div>
      {start.error ? (
        <p role={isSecond ? undefined : "alert"} className="font-bold text-status-over">
          {start.error}
        </p>
      ) : null}
    </>
  );
}
