import { Icon } from '@/components/ui/icons';
import { cn } from '@/utils/cn';

const TONES = {
  primary: 'bg-primary-soft text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  neutral: 'bg-bg text-muted',
};

/** A headline count that is also a filter: press it to show just those. */
export function StatCard({ label, value, icon, tone = 'primary', active, loading, onClick, className }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 rounded-2xl border bg-surface p-3 text-left shadow-sm transition hover:shadow-md sm:p-4',
        active ? 'border-primary ring-1 ring-primary' : 'border-line',
        className
      )}>
      <span className={cn('hidden h-12 w-12 shrink-0 items-center justify-center rounded-xl sm:flex', TONES[tone])}>
        <Icon name={icon} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium text-muted sm:text-sm">{label}</span>
        <span className="block text-xl font-bold tabular-nums text-fg sm:text-2xl">{loading ? <span aria-label="Loading" className="mt-1 block h-6 w-12 animate-pulse rounded-md bg-line" /> : (value ?? '–')}</span>
      </span>
    </button>
  );
}
