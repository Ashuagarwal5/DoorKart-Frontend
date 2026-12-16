import { cn } from '@/utils/cn';

/**
 * The dashboard's panel: a quiet white card with its heading on top. It fills the height of its
 * grid row, so neighbouring panels always line up.
 */
export function DashboardCard({ title, subtitle, action, children, className }) {
  return (
    <section className={cn('flex h-full min-w-0 flex-col rounded-[0.875rem] border border-line/80 bg-surface shadow-[0_1px_2px_rgb(19_23_34/0.04),0_8px_24px_-12px_rgb(19_23_34/0.12)]', className)}>
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-fg">{title}</h2>
          {subtitle ? <p className="text-xs text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </header>
      <div className="flex flex-1 flex-col p-5 pt-4">{children}</div>
    </section>
  );
}
