"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";

import { SignOutButton, useUser } from "@/components/app-shell";
import { PixelIcon } from "@/components/pixel-icon";
import { useThemeChoice } from "@/lib/use-theme-choice";
import { Sprite } from "@/components/town/sprite";
import { TextField } from "@/components/ui/field";
import { SlipButton } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import type { PermitStatus } from "@/lib/api";
import { todayIn } from "@/lib/dates";
import { useFormat } from "@/lib/format";
import { useMovement } from "@/lib/movement";
import { permitPic } from "@/lib/pixel/extra";
import { once } from "@/lib/pixel/px";
import { useChangeMe } from "@/lib/use-change-me";
import type { ThemeChoice } from "@/lib/theme";

import { Refused, SaveRow, SavedNote, goToProblem } from "./box-parts";
import { SettingBox } from "./room-box";
import { useSaving } from "./use-saving";

type Props = { onClose: () => void };

const stampedPermit = once(() => permitPic(true));
const blankPermit = once(() => permitPic(false));

export function PermitBox({ onClose }: Props) {
  const t = useTranslations("Settings");
  const tf = useTranslations("Facts");
  const user = useUser();
  const change = useChangeMe();
  const saving = useSaving();
  const has = user.permitStatus === "comprehensive";
  const choices: { value: PermitStatus; name: string; body: string }[] = [
    { value: "comprehensive", name: t("permitYes"), body: t("permitYesBody") },
    { value: "none", name: t("permitNo"), body: t("permitNoBody") },
  ];
  return (
    <SettingBox title={t("permitTitle")} description={t("permitBody")} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Sprite pic={has ? stampedPermit : blankPermit} lit />
        <p lang="ja" className="min-w-0 flex-1">
          {has ? t("permitNameJa") : tf("noPermitJa")}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {choices.map((c) => (
          <SlipButton
            className="pb-5!"
            key={c.value}
            icon={user.permitStatus === c.value ? "check" : null}
            aria-pressed={user.permitStatus === c.value}
            onClick={() => {
              if (saving.busy || user.permitStatus === c.value) return;
              void saving.run(() => change({ permitStatus: c.value }, ["status", "calendar"]));
            }}
          >
            <span className="block font-bold">{c.name}</span>
            <span className="block">{c.body}</span>
          </SlipButton>
        ))}
      </div>
      <SavedNote show={saving.saved} />
      <Refused>{saving.elsewhere()}</Refused>
    </SettingBox>
  );
}

export function LightBox({ onClose }: Props) {
  const t = useTranslations("Settings");
  const [theme, setTheme] = useThemeChoice();
  return (
    <SettingBox title={t("lightTitle")} description={t("lightBody")} onClose={onClose}>
      <Segmented<ThemeChoice>
        label={t("lightTitle")}
        hideLabel
        value={theme}
        onChange={setTheme}
        options={[
          { value: "system", label: t("theme.system"), icon: <PixelIcon name="device" /> },
          { value: "light", label: t("theme.light"), icon: <PixelIcon name="sun" /> },
          { value: "dark", label: t("theme.dark"), icon: <PixelIcon name="moon" /> },
        ]}
      />
      <p>{t("onThisDevice")}</p>
    </SettingBox>
  );
}

export function MovementBox({ onClose }: Props) {
  const t = useTranslations("Settings");
  const { moving, reduced, setMoving } = useMovement();
  return (
    <SettingBox title={t("movementTitle")} description={t("movementBody")} onClose={onClose}>
      <Segmented
        label={t("movementTitle")}
        hideLabel
        value={moving ? "on" : "off"}
        onChange={(v) => setMoving(v === "on")}
        options={[
          { value: "on", label: t("on"), icon: <PixelIcon name="play" />, disabled: reduced },
          { value: "off", label: t("off"), icon: <PixelIcon name="pause" />, disabled: reduced },
        ]}
      />
      <p>{reduced ? t("movementReduced") : t("onThisDevice")}</p>
    </SettingBox>
  );
}

export function NameBox({ onClose }: Props) {
  const t = useTranslations("Settings");
  const user = useUser();
  const change = useChangeMe();
  const saving = useSaving();
  const [name, setName] = useState(user.displayName);
  const [tried, setTried] = useState(false);
  const empty = name.trim() === "";
  const unsaved = name.trim() !== user.displayName;
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setTried(true);
    if (empty || !(await saving.run(() => change({ displayName: name.trim() })))) goToProblem(form);
  };
  return (
    <SettingBox title={t("nameTitle")} unsaved={unsaved} onClose={onClose}>
      <form onSubmit={save} noValidate className="flex flex-col gap-3">
        <TextField
          label={t("displayName")}
          hint={t("displayNameHint")}
          value={name}
          maxLength={100}
          autoComplete="name"
          error={tried && empty ? t("nameMissing") : saving.at("displayName")}
          onChange={(e) => {
            saving.touch();
            setName(e.target.value);
          }}
        />
        <Refused>{saving.elsewhere("displayName")}</Refused>
        <SaveRow saved={saving.saved && !unsaved} unsaved={unsaved} busy={saving.busy} />
      </form>
      <dl className="flex flex-col gap-3">
        <div>
          <dt className="text-tight font-bold">{t("email")}</dt>
          <dd className="wrap-anywhere">{user.isDemo ? <DemoNote /> : user.email}</dd>
        </div>
        <div>
          <dt className="text-tight font-bold">{t("language")}</dt>
          <dd>{t("languageMore")}</dd>
        </div>
      </dl>
    </SettingBox>
  );
}

/** What a demo account is, and when it goes. */
function DemoNote() {
  const t = useTranslations("Settings");
  const f = useFormat();
  const user = useUser();
  if (!user.demoExpiresAt) return t("demoAccount");
  const day = todayIn(user.timezone, new Date(user.demoExpiresAt));
  return t("demoAccountUntil", { date: f.date(day, "weekday") });
}

export function LeaveBox({ onClose }: Props) {
  const t = useTranslations("Settings");
  const user = useUser();
  return (
    <SettingBox
      title={t("leaveTitle")}
      description={user.isDemo ? t("leaveDemoBody") : t("leaveBody")}
      onClose={onClose}
    >
      <SignOutButton className="self-start" />
    </SettingBox>
  );
}
