import { cn } from '@/utils/cn';

/** An on/off switch; a checkbox underneath, so it is announced and toggled like one. */
export function Switch({ checked, onChange, label, disabled }) {
  return (
    <label className={cn('relative inline-flex cursor-pointer items-center gap-2.5', disabled && 'cursor-not-allowed opacity-60')}>
      <input type="checkbox" role="switch" checked={checked} onChange={onChange} disabled={disabled} className="peer sr-only" />
      <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-success peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
      <span className="text-sm font-semibold text-fg">{label}</span>
    </label>
  );
}
