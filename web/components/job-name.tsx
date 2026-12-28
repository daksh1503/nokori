/** A job in words, with a small square in its own colour. The colour never stands alone. */
export function JobName({
  color,
  name,
  className = "",
}: {
  color: string;
  name: string;
  className?: string;
}) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-2 ${className}`}>
      <span className="job-dot" style={{ background: color }} aria-hidden="true" />
      <span className="min-w-0 wrap-anywhere">{name}</span>
    </span>
  );
}
