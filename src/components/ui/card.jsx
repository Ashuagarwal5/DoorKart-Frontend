import { cn } from "@/utils/cn";

export function Card({ title, action, children, className }) {
  return (
    <section
      className={cn("rounded-2xl border border-line bg-surface shadow-sm", className)}
    >
      {title || action ? (
        <header className="flex items-center justify-between gap-3 rounded-t-2xl border-b border-line bg-tint px-4 py-3">
          {title ? (
            <h2 className="text-[15px] font-bold text-fg">{title}</h2>
          ) : (
            <span />
          )}
          {action}
        </header>
      ) : null}
      <div className="p-4">{children}</div>
    </section>
  );
}

/** A label with its value, for detail screens. */
export function DetailRow({ label, children }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
      <dt className="w-28 shrink-0 text-sm text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-fg">{children}</dd>
    </div>
  );
}
