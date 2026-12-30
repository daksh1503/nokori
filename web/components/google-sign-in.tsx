"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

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

/**
 * Google Identity Services button (SPEC §3). Google gives us an ID token,
 * which we send to the API once; the API sets its own httpOnly session
 * cookie. The ID token is never stored.
 */
export function GoogleSignIn({ onToken }: { onToken: (idToken: string) => void }) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
  const [failed, setFailed] = useState(false);
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  });

  useEffect(() => {
    if (!clientId) return;
    let live = true;
    loadScript()
      .then(() => {
        if (!live || !ref.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          ux_mode: "popup",
          callback: (r) => r.credential && onTokenRef.current(r.credential),
        });
        window.google.accounts.id.renderButton(ref.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text: "signin_with",
          width: 260,
          locale,
        });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [clientId, locale]);

  if (!clientId || failed) {
    return <p className="max-w-xs text-sm text-deck-muted">{t("googleUnavailable")}</p>;
  }
  return <div ref={ref} className="min-h-11" aria-label={t("signInGoogle")} />;
}
