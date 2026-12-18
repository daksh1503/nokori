import type { HTMLAttributes, ReactNode } from "react";

export function Card({ className = "", ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={`rounded-3xl border border-border bg-card p-5 shadow-card sm:p-6 ${className}`}
      {...rest}
    />
  );
}

export function CardHeader({
  title,
  icon,
  action,
  id,
}: {
  title: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 id={id} className="flex items-center gap-2 text-base font-semibold">
        {icon ? (
          <span className="text-accent" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        {title}
      </h2>
      {action}
    </div>
  );
}
