"use client";

import { Archive, ArchiveRestore, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { ApiError, type Branch, type Job } from "@/lib/api";
import { land } from "@/lib/focus";
import { useApi, useCache, useQuery } from "@/lib/query";
import { jobVars, pct } from "@/lib/track";

import { ColorPicker } from "./color-picker";
import { JOB_COLORS, nextColor } from "./job-colors";
import { NotSavedYet, useFormOutcome } from "./saving";
import { useTyped } from "./use-typed";

export { JOB_COLORS, nextColor };

/** An example evening, in minutes from midnight, for the preview. */
const PREVIEW = { from: 900, to: 1320 };

/** The job as it will look on a day, updated as the form is filled in. */
function JobPreview({ name, color }: { name: string; color: string }) {
  const t = useTranslations("Settings");
  return (
    <div
      aria-hidden="true"
      className="relative h-14 overflow-hidden rounded-2xl"
      style={{ background: "var(--strip-x)" }}
    >
      {[360, 720, 1080].map((m) => (
        <span
          key={m}
          className="absolute inset-y-0 w-px bg-foreground/8"
          style={{ left: pct(m) }}
        />
      ))}
      <span
        className="shift-block absolute inset-y-1.5 flex items-center overflow-hidden rounded-xl px-2.5 transition-colors duration-200"
        style={{
          left: pct(PREVIEW.from),
          width: pct(PREVIEW.to - PREVIEW.from),
          ...jobVars(color),
        }}
      >
        <span className="truncate text-sm font-bold">{name.trim() || t("jobPreview")}</span>
      </span>
    </div>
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
  const { typed, change, isStill } = useTyped({
    name: job?.name ?? "",
    color: job?.color ?? nextColor(jobs.data),
    wage: job ? String(job.hourlyWageYen) : "",
    transport: job?.transportYenPerShift ? String(job.transportYenPerShift) : "",
  });
  const { name, color, wage, transport } = typed;
  /** Made by this form while more was typed into it: the next save changes this one. */
  const [made, setMade] = useState<Job>();
  const [unsaved, setUnsaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { done, failed, isHere } = useFormOutcome(setError);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const sent = typed;
    const target = job ?? made;
    const input = {
      name: name.trim(),
      color,
      hourlyWageYen: Number(wage) || 0,
      transportYenPerShift: Number(transport) || 0,
    };
    try {
      const saved = target ? await api.updateJob(target.id, input) : await api.createJob(input);
      // In the list at once, so a second press can't add it twice.
      cache.update<Job[]>("jobs", (list) =>
        list.some((j) => j.id === saved.id)
          ? list.map((j) => (j.id === saved.id ? { ...j, ...saved } : j))
          : [...list, saved],
      );
      cache.invalidate("jobs");
      if (isHere() && !isStill(sent)) {
        setMade(saved);
        setUnsaved(true);
        return;
      }
      toast({ kind: "success", message: t("jobSaved") });
      done(() => onDone(saved));
    } catch (err) {
      failed(err instanceof ApiError ? err.message : te("generic"));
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
      done(onDone);
    } catch (err) {
      failed(err instanceof ApiError ? err.message : te("generic"));
    }
  };

  const remove = async () => {
    if (!job) return;
    try {
      await api.deleteJob(job.id);
      cache.invalidate("jobs", "shifts", "status", "calendar");
      toast({ kind: "success", message: t("jobDeleted") });
      done(onDone);
    } catch (err) {
      failed(
        err instanceof ApiError && err.code === "job_has_shifts"
          ? t("jobHasShifts")
          : te("generic"),
      );
      setConfirmDelete(false);
    }
  };

  return (
    <div className="grid gap-7">
      <form onSubmit={save} className="grid gap-5">
        <JobPreview name={name} color={color} />
        <TextField
          id="job-name"
          label={t("jobName")}
          placeholder={t("jobNamePlaceholder")}
          value={name}
          required
          maxLength={100}
          autoComplete="off"
          onChange={(e) => change({ name: e.target.value })}
        />
        <ColorPicker value={color} onChange={(c) => change({ color: c })} />
        <div className="grid grid-cols-2 items-end gap-4">
          <TextField
            id="job-wage"
            type="number"
            inputMode="numeric"
            min={0}
            label={t("wage")}
            value={wage}
            required
            onChange={(e) => change({ wage: e.target.value })}
          />
          <TextField
            id="job-transport"
            type="number"
            inputMode="numeric"
            min={0}
            label={t("transport")}
            value={transport}
            onChange={(e) => change({ transport: e.target.value })}
          />
        </div>
        {error ? (
          <p role="alert" className="rounded-xl bg-over-soft p-3 text-sm font-medium text-over">
            {error}
          </p>
        ) : unsaved ? (
          <NotSavedYet />
        ) : null}
        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={busy || !name.trim() || wage === ""}
        >
          {busy ? tc("saving") : job || made ? t("saveJob") : t("addJob")}
        </Button>
      </form>
      {job ? <Branches job={job} /> : null}
      {job ? (
        <section aria-labelledby="job-end-title" className="border-t border-rule pt-5">
          <h3 id="job-end-title" className="text-lg font-bold">
            {t("jobEndTitle")}
          </h3>
          <p className="mt-0.5 text-sm text-pretty text-muted">{t("jobEndBody")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setArchived(!job.archived)}>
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
              onBlur={() => setConfirmDelete(false)}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {confirmDelete ? t("deleteConfirm") : tc("delete")}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function Branches({ job }: { job: Job }) {
  const t = useTranslations("Settings");
  const branches = useQuery(`branches:${job.id}`, (api) => api.listBranches(job.id));
  const [editing, setEditing] = useState<Branch | "new" | null>(null);
  const list = useRef<HTMLElement>(null);
  // The form replaces the button that opened it: go back to that button after.
  const close = () => {
    const from = editing === "new" ? "add" : (editing?.id ?? "");
    setEditing(null);
    requestAnimationFrame(() => {
      const button = list.current?.querySelector(`[data-branch="${from}"]`);
      if (!land(button)) land(list.current?.querySelector("h3"));
    });
  };
  return (
    <section ref={list} aria-labelledby="branches-title" className="border-t border-rule pt-5">
      <div className="mb-2 flex min-h-11 items-center justify-between gap-3">
        <h3 id="branches-title" className="text-lg font-bold">
          {t("branches")}
        </h3>
        {editing === null ? (
          <Button variant="secondary" data-branch="add" onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden="true" />
            {t("addBranch")}
          </Button>
        ) : null}
      </div>
      {editing === "new" ? <BranchForm job={job} onDone={close} /> : null}
      <ul className="grid gap-2">
        {(branches.data ?? []).map((b) =>
          editing !== "new" && editing?.id === b.id ? (
            <li key={b.id}>
              <BranchForm job={job} branch={b} onDone={close} />
            </li>
          ) : (
            <li
              key={b.id}
              className="flex items-center gap-3 rounded-2xl bg-surface py-1.5 pr-1.5 pl-4"
            >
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
                data-branch={b.id}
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
  const { typed, change, isStill } = useTyped({
    name: branch?.name ?? "",
    address: branch?.address ?? "",
  });
  const { name, address } = typed;
  /** Made by this form while more was typed into it: the next save changes this one. */
  const [made, setMade] = useState<Branch>();
  const [unsaved, setUnsaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { done, failed, isHere } = useFormOutcome(setError);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const sent = typed;
    const target = branch ?? made;
    try {
      const input = { name: name.trim(), address: address.trim() || null };
      const saved = target
        ? await api.updateBranch(job.id, target.id, input)
        : await api.createBranch(job.id, input);
      cache.invalidate(`branches:${job.id}`);
      if (isHere() && !isStill(sent)) {
        setMade(saved);
        setUnsaved(true);
        return;
      }
      toast({ kind: "success", message: t("branchSaved") });
      done(onDone);
    } catch (err) {
      failed(err instanceof ApiError ? err.message : te("generic"));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!branch) return;
    try {
      await api.deleteBranch(job.id, branch.id);
      cache.invalidate(`branches:${job.id}`, "shifts");
      toast({ kind: "success", message: t("branchDeleted") });
      done(onDone);
    } catch (err) {
      failed(err instanceof ApiError ? err.message : te("generic"));
    }
  };

  return (
    <form onSubmit={save} className="mb-2 grid gap-4 rounded-2xl bg-surface p-4">
      <TextField
        id="branch-name"
        autoFocus
        label={t("branchName")}
        value={name}
        required
        maxLength={100}
        onChange={(e) => change({ name: e.target.value })}
      />
      <TextField
        id="branch-address"
        label={t("branchAddress")}
        value={address}
        maxLength={300}
        onChange={(e) => change({ address: e.target.value })}
      />
      {error ? (
        <p role="alert" className="text-sm text-over">
          {error}
        </p>
      ) : unsaved ? (
        <NotSavedYet />
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {branch ? (
          <Button
            variant="danger"
            onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
            onBlur={() => setConfirmDelete(false)}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {confirmDelete ? t("deleteConfirm") : tc("delete")}
          </Button>
        ) : null}
        <span className="flex-1" />
        <Button variant="ghost" onClick={onDone}>
          {tc("cancel")}
        </Button>
        <Button type="submit" disabled={busy || !name.trim()}>
          {busy ? tc("saving") : tc("save")}
        </Button>
      </div>
    </form>
  );
}
