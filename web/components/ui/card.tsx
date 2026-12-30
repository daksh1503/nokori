import type { HTMLAttributes, ReactNode } from "react";

export function Card({ className = "", ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={`rounded-3xl bg-card p-5 sm:p-6 dark:ring-1 dark:ring-border ${className}`}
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
      <h2 id={id} className="flex items-center gap-2 text-lg font-bold tracking-[-0.01em]">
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
