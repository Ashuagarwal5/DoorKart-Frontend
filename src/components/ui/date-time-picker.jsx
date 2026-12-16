'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { FieldShell, controlClass } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { cn } from '@/utils/cn';
import { parseLocalInput, toLocalInput } from '@/utils/sale';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const shown = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** The 6 weeks (42 days) a month grid shows, starting on the Sunday on or before the 1st. */
function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
}

const HOURS = Array.from({ length: 12 }, (_, index) => index + 1);
const MINUTES = Array.from({ length: 60 }, (_, index) => index);
const MERIDIEM = [0, 1];

/** One scrolling column of choices (hours, minutes, AM/PM); the chosen one is kept in view. */
function TimeColumn({ label, items, selected, onPick, pad = false, format }) {
  const box = useRef(null);
  useEffect(() => {
    const list = box.current;
    const chosen = list?.querySelector('[aria-selected="true"]');
    if (list && chosen) list.scrollTop = chosen.offsetTop - list.clientHeight / 2 + chosen.clientHeight / 2;
  }, [selected]);
  return (
    <div ref={box} role="listbox" aria-label={label} className="relative h-40 snap-y overflow-y-auto overscroll-contain rounded-xl bg-bg p-1 [scrollbar-width:thin]">
      {items.map((item) => {
        const text = format ? format(item) : pad ? String(item).padStart(2, '0') : String(item);
        const chosen = item === selected;
        return (
          <button key={item} type="button" role="option" aria-selected={chosen} onClick={() => onPick(item)} className={cn('flex h-8 w-full snap-center items-center justify-center rounded-lg text-sm tabular-nums transition-colors', chosen ? 'bg-primary font-semibold text-on-primary' : 'text-fg hover:bg-primary-soft')}>
            {text}
          </button>
        );
      })}
    </div>
  );
}

const clamp = (date, min, max) => (min && date < min ? min : max && date > max ? max : date);

/**
 * A date and time chooser that opens as one small card: a month calendar, then hour, minute and
 * AM/PM. Days outside min and max cannot be picked. The value is local "YYYY-MM-DDTHH:mm" text,
 * the same as a datetime-local box, so it can replace one.
 */
export function DateTimePicker({ label, value, onChange, min, max, error, hint, disabled, required, placeholder = 'Choose date and time' }) {
  const own = useId();
  const root = useRef(null);
  const [open, setOpen] = useState(false);
  const date = parseLocalInput(value);
  const minDate = min ? parseLocalInput(min) : null;
  const maxDate = max ? parseLocalInput(max) : null;
  const today = new Date();
  const [view, setView] = useState(() => ({ year: (date ?? today).getFullYear(), month: (date ?? today).getMonth() }));

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const openPicker = () => {
    const base = date ?? clamp(today, minDate, maxDate);
    setView({ year: base.getFullYear(), month: base.getMonth() });
    setOpen(true);
  };
  const commit = (next) => onChange(toLocalInput(clamp(next, minDate, maxDate)));
  const moveMonth = (delta) => setView((current) => {
    const next = new Date(current.year, current.month + delta, 1);
    return { year: next.getFullYear(), month: next.getMonth() };
  });

  const pickDay = (day) => {
    // Keep the time already chosen; the first pick starts at 9:00 am.
    const base = date ?? new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0);
    commit(new Date(day.getFullYear(), day.getMonth(), day.getDate(), base.getHours(), base.getMinutes()));
  };
  const hour12 = date ? date.getHours() % 12 || 12 : null;
  const isPm = date ? date.getHours() >= 12 : false;
  const setTime = ({ hour, minute, pm }) => {
    const base = date ?? clamp(today, minDate, maxDate);
    const h12 = hour ?? (base.getHours() % 12 || 12);
    const afternoon = pm ?? base.getHours() >= 12;
    const hours = (h12 % 12) + (afternoon ? 12 : 0);
    commit(new Date(base.getFullYear(), base.getMonth(), base.getDate(), hours, minute ?? base.getMinutes()));
  };

  const dayDisabled = (day) => (minDate && day < startOfDay(minDate)) || (maxDate && day > maxDate);
  const grid = monthGrid(view.year, view.month);

  return (
    <FieldShell label={label} required={required} error={error} hint={hint}>
      {({ id, describedBy }) => (
        <div ref={root} className="relative" onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={open ? own + '-card' : undefined}
            aria-describedby={describedBy}
            onClick={() => (open ? setOpen(false) : openPicker())}
            className={cn(controlClass(error), 'flex min-h-10 items-center justify-between gap-2 text-left', !date && 'text-muted')}>
            <span className="truncate">{date ? shown.format(date) : placeholder}</span>
            <Icon name="calendar" className="h-4 w-4 shrink-0 text-muted" />
          </button>

          {open ? (
            <div id={own + '-card'} role="dialog" aria-label={label} className="absolute left-0 top-full z-30 mt-1.5 w-[19.5rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-3 shadow-lg">
              <div className="flex items-center justify-between">
                <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-fg"><Icon name="chevronLeft" className="h-4 w-4" /></button>
                <p className="text-sm font-semibold text-fg" aria-live="polite">{MONTHS[view.month]} {view.year}</p>
                <button type="button" aria-label="Next month" onClick={() => moveMonth(1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-fg"><Icon name="chevronRight" className="h-4 w-4" /></button>
              </div>

              <div className="mt-2 grid grid-cols-7 text-center text-[11px] font-medium text-muted">
                {WEEKDAYS.map((weekday) => <span key={weekday} className="py-1">{weekday}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-y-0.5">
                {grid.map((day) => {
                  const inMonth = day.getMonth() === view.month;
                  const isSelected = date && sameDay(day, date);
                  const isToday = sameDay(day, today);
                  const blocked = dayDisabled(day);
                  return (
                    <button
                      key={day.toISOString()}
                      type="button"
                      disabled={blocked}
                      aria-label={day.toDateString()}
                      aria-pressed={isSelected || undefined}
                      onClick={() => pickDay(day)}
                      className={cn(
                        'mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm tabular-nums transition-colors',
                        isSelected ? 'bg-primary font-semibold text-on-primary' : blocked ? 'cursor-not-allowed text-muted/40 line-through decoration-transparent' : inMonth ? 'text-fg hover:bg-primary-soft' : 'text-muted hover:bg-bg',
                        isToday && !isSelected && 'font-semibold text-primary ring-1 ring-primary/40'
                      )}>
                      {day.getDate()}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 border-t border-line pt-3">
                <p className="mb-1.5 text-[11px] font-medium text-muted">Time <span className="font-normal">(scroll each column)</span></p>
                <div className="grid grid-cols-3 gap-2">
                  <TimeColumn label="Hour" items={HOURS} selected={hour12} onPick={(hour) => setTime({ hour })} />
                  <TimeColumn label="Minute" items={MINUTES} selected={date ? date.getMinutes() : null} pad onPick={(minute) => setTime({ minute })} />
                  <TimeColumn label="AM or PM" items={MERIDIEM} selected={date ? (isPm ? 1 : 0) : null} format={(value) => (value ? 'PM' : 'AM')} onPick={(value) => setTime({ pm: value === 1 })} />
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between">
                <button type="button" onClick={() => commit(new Date())} className="text-xs font-semibold text-primary hover:underline">Now</button>
                <button type="button" onClick={() => setOpen(false)} className="rounded-lg bg-primary px-4 py-1.5 text-sm font-semibold text-on-primary hover:bg-primary-hover">Done</button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </FieldShell>
  );
}
