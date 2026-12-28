import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

import { PixelIcon } from "@/components/pixel-icon";

type Common = { label: ReactNode; hint?: ReactNode; error?: ReactNode };

/** Label above, hint or error below. */
export function FieldWrap({
  id,
  label,
  hint,
  error,
  children,
}: Common & { id: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-tight font-bold">
        {label}
      </label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          className="flex gap-1.5 text-tight font-bold text-status-over"
          role="alert"
        >
          <PixelIcon name="alert" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-tight text-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function describedBy(id: string, hint: ReactNode, error: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export function TextField({
  label,
  hint,
  error,
  id: idProp,
  className = "",
  ...rest
}: Common & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldWrap id={id} label={label} hint={hint} error={error}>
      <span className="relative block">
        <input
          id={id}
          className={`field ${className}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          {...rest}
        />
        {rest.type === "date" ? (
          <PixelIcon
            name="board"
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2"
          />
        ) : null}
      </span>
    </FieldWrap>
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
}: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldWrap id={id} label={label} hint={hint} error={error}>
      <span className="relative block">
        <select
          id={id}
          className={`field appearance-none !pr-10 ${className}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          {...rest}
        >
          {children}
        </select>
        <PixelIcon
          name="down"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2"
        />
      </span>
    </FieldWrap>
  );
}
