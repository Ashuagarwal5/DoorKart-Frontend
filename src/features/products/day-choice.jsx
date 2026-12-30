import { controlClass } from '@/components/ui/field';
import { cn } from '@/utils/cn';

const CHOICES = [2, 3, 5, 7, 10, 15, 30];
const chipClass = 'rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50';
const chipActiveClass = 'border-primary bg-primary-soft text-primary';

/** How many days after delivery: the shop's default (empty), a usual number, or another one. */
export function DayChoice({ label, name, value, onChange, disabled, error }) {
  return (
    <div>
      <p className="text-xs font-medium text-fg">{label}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={disabled} onClick={() => onChange('')} aria-pressed={value === ''} className={cn(chipClass, value === '' && chipActiveClass)}>Shop default</button>
        {CHOICES.map((days) => (
          <button key={days} type="button" disabled={disabled} onClick={() => onChange(String(days))} aria-pressed={value === String(days)} className={cn(chipClass, value === String(days) && chipActiveClass)}>
            {days} days
          </button>
        ))}
        <input type="number" min={1} max={60} step={1} aria-label={`${name} (custom)`} placeholder="Other" value={CHOICES.includes(Number(value)) ? '' : value} disabled={disabled} onChange={(event) => onChange(event.target.value)} aria-invalid={error ? true : undefined} className={cn(controlClass(error), 'h-9 w-24 text-sm')} />
      </div>
      {error ? <p role="alert" className="mt-1 text-xs font-medium text-danger">{error}</p> : null}
    </div>
  );
}
