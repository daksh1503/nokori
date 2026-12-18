"use client";

import { Archive, ArchiveRestore, Check, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { ApiError, type Branch, type Job } from "@/lib/api";
import { useApi, useCache, useQuery } from "@/lib/query";

/** Job colours: each passes 3:1 against white and the dark card for graphics. */
export const JOB_COLORS = [
  "#0F766E",
  "#C2410C",
  "#1D4ED8",
  "#7E22CE",
  "#BE185D",
  "#15803D",
  "#B45309",
  "#475569",
];

export function nextColor(jobs: Job[] = []): string {
  const used = new Set(jobs.map((j) => j.color.toUpperCase()));
  return JOB_COLORS.find((c) => !used.has(c)) ?? JOB_COLORS[jobs.length % JOB_COLORS.length]!;
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const t = useTranslations("Settings");
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{t("jobColor")}</legend>
      <div className="flex flex-wrap gap-2">
        {JOB_COLORS.map((c) => (
          <label key={c} className="relative cursor-pointer">
            <input
              type="radio"
              name="job-color"
              value={c}
              checked={value.toUpperCase() === c}
              onChange={() => onChange(c)}
              className="peer sr-only"
              aria-label={t("jobColorOption", { color: c })}
            />
            <span
              className="flex size-11 items-center justify-center rounded-full ring-offset-2 ring-offset-card peer-checked:ring-3 peer-checked:ring-foreground peer-focus-visible:outline-3 peer-focus-visible:outline-accent"
              style={{ background: c }}
            >
              {value.toUpperCase() === c ? (
                <Check className="size-5 text-white" aria-hidden="true" />
              ) : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Add or edit a job (and, when editing, its branches). */
export function JobSheet({
  job,
  open,
  onClose,
}: {
  job?: Job;
  open: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("Settings");
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={job ? t("editJob") : t("addJob")}
    >
      {open ? <JobForm key={job?.id ?? "new"} job={job} onDone={onClose} /> : null}
    </Sheet>
  );
}

export function JobForm({ job, onDone }: { job?: Job; onDone: (j?: Job) => void }) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const te = useTranslations("Errors");
  const api = useApi();
  const cache = useCache();
  const toast = useToast();
  const jobs = useQuery("jobs", (a) => a.listJobs());
  const [name, setName] = useState(job?.name ?? "");
  const [color, setColor] = useState(job?.color ?? nextColor(jobs.data));
  const [wage, setWage] = useState(job ? String(job.hourlyWageYen) : "");
  const [transport, setTransport] = useState(
    job?.transportYenPerShift ? String(job.transportYenPerShift) : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const input = {
      name: name.trim(),
      color,
      hourlyWageYen: Number(wage) || 0,
      transportYenPerShift: Number(transport) || 0,
    };
    try {
      const saved = job ? await api.updateJob(job.id, input) : await api.createJob(input);
      cache.invalidate("jobs");
      toast({ kind: "success", message: t("jobSaved") });
      onDone(saved);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : te("generic"));
    } finally {
      setBusy(false);
    }
  };

  const setArchived = async (archived: boolean) => {
    if (!job) return;
    try {
      await api.updateJob(job.id, { archived });
      cache.invalidate("jobs");
      toast({ kind: "success", message: archived ? t("jobArchived") : t("jobRestored") });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : te("generic"));
    }
  };

  const remove = async () => {
    if (!job) return;
    try {
      await api.deleteJob(job.id);
      cache.invalidate("jobs", "shifts", "status", "calendar");
      toast({ kind: "success", message: t("jobDeleted") });
      onDone();
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === "job_has_shifts"
          ? t("jobHasShifts")
          : te("generic"),
      );
      setConfirmDelete(false);
    }
  };

  return (
    <div className="grid gap-6">
      <form onSubmit={save} className="grid gap-4">
        <TextField
          id="job-name"
          label={t("jobName")}
          placeholder={t("jobNamePlaceholder")}
          value={name}
          required
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
        />
        <ColorPicker value={color} onChange={setColor} />
        <div className="grid grid-cols-2 gap-4">
          <TextField
            id="job-wage"
            type="number"
            inputMode="numeric"
            min={0}
            label={t("wage")}
            value={wage}
            required
            onChange={(e) => setWage(e.target.value)}
          />
          <TextField
            id="job-transport"
            type="number"
            inputMode="numeric"
            min={0}
            label={t("transport")}
            value={transport}
            onChange={(e) => setTransport(e.target.value)}
          />
        </div>
        {error ? (
          <p role="alert" className="rounded-xl bg-over-soft p-3 text-sm text-over">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          {job ? (
            <>
              <Button variant="ghost" onClick={() => setArchived(!job.archived)}>
                {job.archived ? (
                  <ArchiveRestore className="size-4" aria-hidden="true" />
                ) : (
                  <Archive className="size-4" aria-hidden="true" />
                )}
                {job.archived ? t("unarchive") : t("archive")}
              </Button>
              <Button
                variant="danger"
                onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                {confirmDelete ? t("deleteConfirm") : tc("delete")}
              </Button>
            </>
          ) : null}
          <span className="flex-1" />
          <Button type="submit" disabled={busy || !name.trim() || wage === ""}>
            {busy ? tc("saving") : tc("save")}
          </Button>
        </div>
      </form>
      {job ? <Branches job={job} /> : null}
    </div>
  );
}

function Branches({ job }: { job: Job }) {
  const t = useTranslations("Settings");
  const branches = useQuery(`branches:${job.id}`, (api) => api.listBranches(job.id));
  const [editing, setEditing] = useState<Branch | "new" | null>(null);
  return (
    <section aria-labelledby="branches-title" className="border-t border-border pt-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 id="branches-title" className="font-semibold">
          {t("branches")}
        </h3>
        {editing === null ? (
          <Button variant="secondary" onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden="true" />
            {t("addBranch")}
          </Button>
        ) : null}
      </div>
      {editing === "new" ? <BranchForm job={job} onDone={() => setEditing(null)} /> : null}
      <ul className="grid gap-2">
        {(branches.data ?? []).map((b) =>
          editing !== "new" && editing?.id === b.id ? (
            <li key={b.id}>
              <BranchForm job={job} branch={b} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={b.id} className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2">
              <MapPin className="size-4 shrink-0 text-muted" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{b.name}</span>
                {b.address ? (
                  <span className="block truncate text-sm text-muted">{b.address}</span>
                ) : null}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${t("editBranch")}: ${b.name}`}
                onClick={() => setEditing(b)}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
            </li>
          ),
        )}
      </ul>
      {branches.data?.length === 0 && editing === null ? (
        <p className="text-sm text-muted">{t("noBranches")}</p>
      ) : null}
    </section>
  );
}

function BranchForm({ job, branch, onDone }: { job: Job; branch?: Branch; onDone: () => void }) {
  const t = useTranslations("Settings");
  const tc = useTranslations("Common");
  const te = useTranslations("Errors");
  const api = useApi();
  const cache = useCache();
  const toast = useToast();
  const [name, setName] = useState(branch?.name ?? "");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [error, setError] = useState<string>();

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const input = { name: name.trim(), address: address.trim() || null };
      if (branch) await api.updateBranch(job.id, branch.id, input);
      else await api.createBranch(job.id, input);
      cache.invalidate(`branches:${job.id}`);
      toast({ kind: "success", message: t("branchSaved") });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : te("generic"));
    }
  };
  const remove = async () => {
    if (!branch) return;
    try {
      await api.deleteBranch(job.id, branch.id);
      cache.invalidate(`branches:${job.id}`, "shifts");
      toast({ kind: "success", message: t("branchDeleted") });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : te("generic"));
    }
  };

  return (
    <form onSubmit={save} className="mb-2 grid gap-3 rounded-2xl border border-border p-3">
      <TextField
        id="branch-name"
        label={t("branchName")}
        value={name}
        required
        maxLength={100}
        onChange={(e) => setName(e.target.value)}
      />
      <TextField
        id="branch-address"
        label={t("branchAddress")}
        value={address}
        maxLength={300}
        onChange={(e) => setAddress(e.target.value)}
      />
      {error ? (
        <p role="alert" className="text-sm text-over">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {branch ? (
          <Button variant="danger" onClick={remove}>
            <Trash2 className="size-4" aria-hidden="true" />
            {tc("delete")}
          </Button>
        ) : null}
        <span className="flex-1" />
        <Button variant="ghost" onClick={onDone}>
          {tc("cancel")}
        </Button>
        <Button type="submit" disabled={!name.trim()}>
          {tc("save")}
        </Button>
      </div>
    </form>
  );
}
