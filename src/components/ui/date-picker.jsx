'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { Icon } from '@/components/ui/icons';
import { dayKey, MonthCalendar } from '@/components/ui/month-calendar';
import { cn } from '@/utils/cn';

/** "YYYY-MM-DD" (the value a date box uses) to a local Date, or null. */
const parseDay = (text) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text ?? '');
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};
const toDay = dayKey;
const shown = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * A date chooser that opens the panel's own calendar instead of the browser's. The value is
 * "YYYY-MM-DD" text (or ''), exactly like a date box, so it can replace one.
 *
 * `labelStyle`: "field" (form label above), "filter" (small capitals above, like the filter
 * dropdowns, so a filter row lines up), or "inline" (the label inside the box, for one-line bars).
 *
 * In a From / To pair each field's `min` or `max` is the other field's date, so the calendar
 * also shades the period between them.
 */
export function DatePicker({
  label,
  value,
  onChange,
  min,
  max,
  placeholder = 'Any date',
  labelStyle = 'field',
  className,
  hint,
  error,
  disabled,
  clearable = true,
}) {
  const own = useId();
  const root = useRef(null);
  const card = useRef(null);
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const date = parseDay(value);
  const minDate = parseDay(min);
  const maxDate = parseDay(max);
  const [view, setView] = useState(() => {
    const base = date ?? new Date();
    return { year: base.getFullYear(), month: base.getMonth() };
  });

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    // Start keyboard users on the chosen day, or the first day they can pick.
    const target = card.current?.querySelector('[data-selected]') ?? card.current?.querySelector('button[aria-label]:not([disabled])');
    target?.focus({ preventScroll: true });
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const openCard = () => {
    const base = date ?? maxDate ?? new Date();
    setView({ year: base.getFullYear(), month: base.getMonth() });
    // Open towards the side with room, so the card never runs off the screen's right edge.
    const box = root.current?.getBoundingClientRect();
    setAlignRight(Boolean(box && box.left + 312 > window.innerWidth - 8));
    setOpen(true);
  };
  const pick = (day) => {
    onChange(toDay(day));
    setOpen(false);
  };
  const today = new Date();
  const todayAllowed = !(minDate && today < minDate) && !(maxDate && toDay(today) > toDay(maxDate));

  const button = (
    <button
      id={`${own}-button`}
      type="button"
      disabled={disabled}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-labelledby={labelStyle === 'inline' ? undefined : `${own}-label ${own}-button`}
      aria-label={labelStyle === 'inline' ? `${label}: ${date ? shown.format(date) : placeholder}` : undefined}
      onClick={() => (open ? setOpen(false) : openCard())}
      className={cn(
        'flex min-h-10 w-full items-center gap-2 rounded-lg border bg-surface pl-3 text-left text-sm transition-colors disabled:bg-bg disabled:text-muted',
        clearable && date ? 'pr-9' : 'pr-3',
        error ? 'border-danger' : open ? 'border-primary' : 'border-line hover:border-primary/60'
      )}>
      <Icon name="calendar" className="h-4 w-4 shrink-0 text-muted" />
      {labelStyle === 'inline' ? <span className="shrink-0 text-xs font-semibold text-muted">{label}</span> : null}
      <span className={cn('min-w-0 flex-1 truncate', date ? 'text-fg' : 'text-muted/80')}>{date ? shown.format(date) : placeholder}</span>
    </button>
  );

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {labelStyle === 'inline' ? null : (
        <span id={`${own}-label`} className={labelStyle === 'filter' ? 'text-xs font-semibold uppercase tracking-[0.06em] text-muted' : 'text-sm font-medium text-fg'}>
          {label}
        </span>
      )}
      <div ref={root} className="relative" onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}>
        {button}
        {clearable && date && !disabled ? (
          <button type="button" aria-label={`Clear ${label}`} onClick={() => onChange('')} className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-bg hover:text-fg">
            <Icon name="close" className="h-3.5 w-3.5" />
          </button>
        ) : null}

        {open ? (
          <div
            ref={card}
            role="dialog"
            aria-label={`Choose ${label}`}
            className={cn('absolute top-full z-40 mt-1.5 w-[19.5rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-3 shadow-lg', alignRight ? 'right-0' : 'left-0')}>
            <MonthCalendar
              view={view}
              onView={setView}
              selected={date}
              min={minDate}
              max={maxDate}
              onPick={pick}
              rangeStart={date && (minDate || maxDate) ? date : null}
              rangeEnd={date ? (minDate ?? maxDate) : null}
            />
            <div className={cn('mt-2 flex items-center border-t border-line pt-2', clearable ? 'justify-between' : 'justify-end')}>
              {clearable ? (
                <button type="button" onClick={() => { onChange(''); setOpen(false); }} className="rounded-md px-2 py-1 text-xs font-semibold text-muted hover:bg-bg hover:text-fg">
                  Clear
                </button>
              ) : null}
              <button type="button" disabled={!todayAllowed} onClick={() => pick(today)} className="rounded-md px-2 py-1 text-xs font-semibold text-primary hover:bg-primary-soft disabled:opacity-40">
                Today
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      {error ? <p role="alert" className="text-xs font-medium text-danger">{error}</p> : null}
    </div>
  );
}
