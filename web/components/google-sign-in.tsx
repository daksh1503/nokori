"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState } from "react";

type CredentialResponse = { credential?: string };
type GoogleId = {
  initialize: (cfg: {
    client_id: string;
    callback: (r: CredentialResponse) => void;
    ux_mode?: "popup";
  }) => void;
  renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const SCRIPT_SRC = "https://accounts.google.com/gsi/client";

function loadScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
  return new Promise((resolve, reject) => {
    const s = existing ?? document.createElement("script");
    s.addEventListener("load", () => resolve(), { once: true });
    s.addEventListener("error", () => reject(new Error("gsi load failed")), { once: true });
    if (!existing) {
      s.src = SCRIPT_SRC;
      s.async = true;
      document.head.appendChild(s);
    }
  });
}

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

/**
 * Google Identity Services button (SPEC §3). Google gives us an ID token,
 * which we send to the API once; the API sets its own httpOnly session
 * cookie. The ID token is never stored. Without a client ID there is no button.
 */
export function GoogleSignIn({
  onToken,
  busy = false,
}: {
  onToken: (idToken: string) => void;
  /** The token is on its way to the API. */
  busy?: boolean;
}) {
  const t = useTranslations("Landing");
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const onNewToken = useEffectEvent(onToken);

  useEffect(() => {
    if (!CLIENT_ID) return;
    let live = true;
    loadScript()
      .then(() => {
        if (!live || !ref.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          ux_mode: "popup",
          callback: (r) => r.credential && onNewToken(r.credential),
        });
        window.google.accounts.id.renderButton(ref.current, {
          theme: "outline",
          size: "large",
          shape: "rectangular",
          text: "signin_with",
          width: 220,
          locale,
        });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [locale]);

  if (!CLIENT_ID) return null;
  if (failed) return <p className="basis-full text-tight">{t("googleBlocked")}</p>;
  return (
    <>
      {/* Google draws its own button; the room for it is kept free. */}
      <div
        ref={ref}
        className="grid min-h-11 min-w-[220px] flex-1 place-items-center"
        hidden={busy}
      />
      {busy ? (
        <p role="status" className="flex-1 text-center font-bold">
          {t("signingIn")}
        </p>
      ) : null}
    </>
  );
}
