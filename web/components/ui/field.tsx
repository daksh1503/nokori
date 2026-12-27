import { ChevronDown } from "lucide-react";
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

type Tone = "page" | "sky";

const base =
  "min-h-12 w-full min-w-0 rounded-xl text-base transition-[border-color,background-color] duration-150 disabled:cursor-not-allowed";

const tones: Record<Tone, string> = {
  page: "border border-field bg-card px-3.5 text-foreground placeholder:text-muted hover:border-foreground/60 focus:border-accent focus-visible:outline-accent disabled:bg-surface disabled:text-muted disabled:hover:border-border aria-[invalid=true]:border-over",
  // On the sky: the value is the readout, so it is large and nearly bare.
  sky: "border border-white/20 bg-black/25 px-3.5 text-white scheme-dark! hover:bg-black/35 focus:border-white focus-visible:outline-white! aria-[invalid=true]:border-deck-over",
};

type Common = { label: ReactNode; hint?: ReactNode; error?: ReactNode; tone?: Tone };

function Wrap({
  id,
  label,
  hint,
  error,
  tone = "page",
  children,
}: Common & { id: string; children: ReactNode }) {
  const sky = tone === "sky";
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={`text-sm font-medium ${sky ? "text-deck-muted" : ""}`}>
        {label}
      </label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          className={`text-sm font-medium ${sky ? "text-white" : "text-over"}`}
          role="alert"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className={`text-sm ${sky ? "text-deck-muted" : "text-muted"}`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, hint: ReactNode, error: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export function TextField({
  label,
  hint,
  error,
  tone = "page",
  className = "",
  id: idProp,
  ...rest
}: Common & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Wrap id={id} label={label} hint={hint} error={error} tone={tone}>
      <input
        id={id}
        className={`${base} ${tones[tone]} ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...rest}
      />
    </Wrap>
  );
}

export function SelectField({
  label,
  hint,
  error,
  id: idProp,
  className = "",
  children,
  ...rest
}: Omit<Common, "tone"> & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <span className="relative block">
        <select
          id={id}
          className={`${base} ${tones.page} appearance-none truncate pr-10 ${className}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
      </span>
    </Wrap>
  );
}
