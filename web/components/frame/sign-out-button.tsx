"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { useSignOut } from "@/lib/session";

export function SignOutButton({
  className = "",
  label,
}: {
  className?: string;
  label?: ReactNode;
}) {
  const t = useTranslations("Nav");
  const signOut = useSignOut();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      className={className}
      busy={busy ? t("signingOut") : undefined}
      onClick={async () => {
        setBusy(true);
        await signOut().catch(() => undefined);
        router.replace("/");
      }}
    >
      {label ?? t("signOut")}
    </Button>
  );
}
