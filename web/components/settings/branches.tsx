"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";

import { PixelIcon } from "@/components/pixel-icon";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { TextField } from "@/components/ui/field";
import { SlipButton } from "@/components/ui/panel";
import { ErrorState, Loading } from "@/components/ui/states";
import type { Branch, Job } from "@/lib/api";
import { useApi, useCache, useQuery } from "@/lib/query";

import { Refused, SaveRow, SavedNote, goToProblem } from "./box-parts";
import { useRowFocus } from "./use-row-focus";
import { useSaving } from "./use-saving";

/** The places of one job. */
export function Branches({ job, onUnsaved }: { job: Job; onUnsaved: (unsaved: boolean) => void }) {
  const t = useTranslations("Settings");
  const branches = useQuery(`branches:${job.id}`, (api) => api.listBranches(job.id));
  const [editing, setEditing] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { box, giveBack } = useRowFocus<HTMLElement>(branches.data?.map((b) => b.id));
  const open = (id: string) => {
    setSaved(false);
    setEditing(id);
  };
  const close = (done: boolean, isGone = false) => {
    onUnsaved(false);
    setSaved(done);
    giveBack(editing === "new" || isGone ? null : editing);
    setEditing(null);
  };
  const form = (branch?: Branch) => (
    <BranchForm job={job} branch={branch} onClose={close} onUnsaved={onUnsaved} />
  );
  return (
    <section ref={box} aria-labelledby="branches-title" className="flex flex-col gap-2">
      <h3 id="branches-title" className="text-lead font-bold">
        {t("branches")}
      </h3>
      {branches.error ? (
        <ErrorState error={branches.error} onRetry={branches.refetch} />
      ) : !branches.data ? (
        <Loading />
      ) : (
        <>
          {branches.data.length === 0 && editing === null ? <p>{t("noBranches")}</p> : null}
          <ul className="flex flex-col gap-1">
            {branches.data.map((b) => (
              <li key={b.id}>
                {editing === b.id ? (
                  form(b)
                ) : (
                  <SlipButton
                    data-row={b.id}
                    icon="pencil"
                    className="pb-2.5!"
                    onClick={() => open(b.id)}
                  >
                    <span className="block font-bold wrap-anywhere">{b.name}</span>
                    {b.address ? (
                      <span className="block text-tight wrap-anywhere text-soft">{b.address}</span>
                    ) : null}
                  </SlipButton>
                )}
              </li>
            ))}
          </ul>
          {editing === "new" ? (
            form()
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" data-add="" onClick={() => open("new")}>
                <PixelIcon name="plus" />
                {t("addBranch")}
              </Button>
              <SavedNote show={saved} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

function BranchForm({
  job,
  branch,
  onClose,
  onUnsaved,
}: {
  job: Job;
  branch?: Branch;
  onClose: (saved: boolean, isGone?: boolean) => void;
  onUnsaved: (unsaved: boolean) => void;
}) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const api = useApi();
  const cache = useCache();
  const saving = useSaving();
  const [name, setName] = useState(branch?.name ?? "");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [missing, setMissing] = useState(false);
  const [asking, setAsking] = useState(false);
  const unsaved = name !== (branch?.name ?? "") || address !== (branch?.address ?? "");
  useEffect(() => onUnsaved(unsaved), [unsaved, onUnsaved]);

  const noName = name.trim() === "";
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setMissing(noName);
    if (noName) return goToProblem(form);
    const input = { name: name.trim(), address: address.trim() || null };
    const done = await saving.run(async () => {
      if (branch) await api.updateBranch(job.id, branch.id, input);
      else await api.createBranch(job.id, input);
      cache.invalidate(`branches:${job.id}`);
    });
    if (done) onClose(true);
    else goToProblem(form);
  };
  const remove = async () => {
    if (!branch) return;
    const gone = await saving.run(async () => {
      await api.deleteBranch(job.id, branch.id);
      cache.invalidate(`branches:${job.id}`, "shifts");
    });
    if (gone) onClose(true, true);
    else setAsking(false);
  };

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-3 border-l-4 border-picked pl-3">
      <TextField
        label={t("branchName")}
        value={name}
        required
        autoFocus
        maxLength={100}
        error={missing && noName ? t("branchNameMissing") : saving.at("name")}
        onChange={(e) => {
          saving.touch();
          setName(e.target.value);
        }}
      />
      <TextField
        label={t("branchAddress")}
        hint={t("optional")}
        value={address}
        maxLength={300}
        error={saving.at("address")}
        onChange={(e) => {
          saving.touch();
          setAddress(e.target.value);
        }}
      />
      {asking && branch ? (
        <Confirm
          title={t("removeAsk", { name: branch.name })}
          yes={t("remove")}
          no={t("keep")}
          busy={saving.busy ? t("removing") : undefined}
          onYes={remove}
          onNo={() => setAsking(false)}
        >
          <p>{t("removeBranchBody")}</p>
        </Confirm>
      ) : (
        <SaveRow saved={false} busy={saving.busy}>
          {branch ? (
            <Button variant="ghost" onClick={() => setAsking(true)}>
              {t("remove")}
            </Button>
          ) : null}
          <Button variant="secondary" onClick={() => onClose(false)}>
            {tc("cancel")}
          </Button>
        </SaveRow>
      )}
      {/* Below Save, so that Save does not move when it is pressed again. */}
      <Refused>{saving.elsewhere("name", "address")}</Refused>
    </form>
  );
}
