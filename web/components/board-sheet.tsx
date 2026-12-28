"use client";

import { useTranslations } from "next-intl";

import { Sheet } from "@/components/ui/sheet";

/** The notice board: the coming shifts as slips, and "Add a shift". */
export function BoardSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("Board");
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("title")}>
      {null}
    </Sheet>
  );
}
