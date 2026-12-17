'use client';

import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/ui/icons';
import { cn } from '@/utils/cn';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
export const sameDay = (a, b) => Boolean(a && b) && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** The 6 weeks (42 days) a month grid shows, starting on the Sunday on or before the 1st. */
function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index));
}

const ARROW_STEP = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/**
 * The panel's one calendar, used by every date and date-time field. It shows a month of days with
 * previous / next buttons, and the title opens a month-and-year chooser for long jumps.
 *
 * `view` is { year, month } and changes through `onView`. `selected` is a Date or null. Days before
 * `min` or after `max` cannot be picked. With `rangeStart` and `rangeEnd` (Dates) the days between
 * are shaded, so a From / To pair shows the period it covers. Arrow keys move between days.
 */
export function MonthCalendar({ view, onView, selected, min, max, onPick, rangeStart, rangeEnd }) {
  const [mode, setMode] = useState('days');
  const [pickerYear, setPickerYear] = useState(view.year);
  const grid = useRef(null);
  const pendingFocus = useRef(null);
  const today = new Date();
  const minDay = min ? startOfDay(min) : null;
  const maxDay = max ? startOfDay(max) : null;
  const blocked = (day) => (minDay && day < minDay) || (maxDay && day > maxDay);

  const moveMonth = (delta) => {
    const next = new Date(view.year, view.month + delta, 1);
    onView({ year: next.getFullYear(), month: next.getMonth() });
  };

  // After a keyboard move into another month, focus the day once that month is drawn.
  useEffect(() => {
    if (!pendingFocus.current) return;
    const target = grid.current?.querySelector(`[data-day="${pendingFocus.current}"]`);
    pendingFocus.current = null;
    target?.focus();
  });

  const onGridKey = (event) => {
    const step = ARROW_STEP[event.key];
    const from = event.target.getAttribute?.('data-day');
    if (!step || !from) return;
    event.preventDefault();
    const [y, m, d] = from.split('-').map(Number);
    const next = new Date(y, m - 1, d + step);
    const key = dayKey(next);
    if (next.getMonth() !== view.month || next.getFullYear() !== view.year) {
      pendingFocus.current = key;
      onView({ year: next.getFullYear(), month: next.getMonth() });
    } else {
      grid.current?.querySelector(`[data-day="${key}"]`)?.focus();
    }
  };

  const low = rangeStart && rangeEnd ? startOfDay(rangeStart < rangeEnd ? rangeStart : rangeEnd) : null;
  const high = rangeStart && rangeEnd ? startOfDay(rangeStart < rangeEnd ? rangeEnd : rangeStart) : null;

  if (mode === 'months') {
    return (
      <div>
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Previous year" onClick={() => setPickerYear(pickerYear - 1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-fg">
            <Icon name="chevronLeft" className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => setMode('days')} className="rounded-lg px-2 py-1 text-sm font-semibold text-fg hover:bg-bg" aria-label={`Back to the days of ${MONTHS[view.month]} ${view.year}`}>
            {pickerYear}
          </button>
          <button type="button" aria-label="Next year" onClick={() => setPickerYear(pickerYear + 1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-fg">
            <Icon name="chevronRight" className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {MONTHS.map((name, month) => {
            const current = month === view.month && pickerYear === view.year;
            const isThisMonth = month === today.getMonth() && pickerYear === today.getFullYear();
            return (
              <button
                key={name}
                type="button"
                aria-pressed={current}
                onClick={() => {
                  onView({ year: pickerYear, month });
                  setMode('days');
                }}
                className={cn(
                  'rounded-lg py-2.5 text-sm transition-colors',
                  current ? 'bg-primary font-semibold text-on-primary' : 'text-fg hover:bg-primary-soft',
                  isThisMonth && !current && 'font-semibold text-primary ring-1 ring-primary/40'
                )}>
                {name.slice(0, 3)}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-fg">
          <Icon name="chevronLeft" className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setPickerYear(view.year);
            setMode('months');
          }}
          aria-label={`${MONTHS[view.month]} ${view.year}. Choose another month or year`}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-fg hover:bg-bg">
          <span aria-live="polite">{MONTHS[view.month]} {view.year}</span>
          <Icon name="chevronDown" className="h-3.5 w-3.5 text-muted" />
        </button>
        <button type="button" aria-label="Next month" onClick={() => moveMonth(1)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-fg">
          <Icon name="chevronRight" className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-muted">
        {WEEKDAYS.map((weekday) => <span key={weekday} className="py-1">{weekday}</span>)}
      </div>
      <div ref={grid} role="grid" aria-label={`${MONTHS[view.month]} ${view.year}`} onKeyDown={onGridKey} className="grid grid-cols-7 gap-y-0.5">
        {monthGrid(view.year, view.month).map((day) => {
          const inMonth = day.getMonth() === view.month;
          const isSelected = sameDay(day, selected);
          const isToday = sameDay(day, today);
          const disabled = blocked(day);
          const isEdge = low && (sameDay(day, low) || sameDay(day, high));
          const inRange = low && day > low && day < high;
          return (
            // The band behind a day shades a From / To period; the round button sits on it.
            <div
              key={day.toISOString()}
              className={cn(
                'flex justify-center',
                inRange && 'bg-primary-soft/70',
                isEdge && !sameDay(low, high) && sameDay(day, low) && 'rounded-l-full bg-gradient-to-r from-transparent from-50% to-primary-soft/70 to-50%',
                isEdge && !sameDay(low, high) && sameDay(day, high) && 'rounded-r-full bg-gradient-to-l from-transparent from-50% to-primary-soft/70 to-50%'
              )}>
              <button
                type="button"
                disabled={disabled}
                data-day={dayKey(day)}
                data-selected={isSelected || undefined}
                tabIndex={isSelected || (!selected && isToday) ? 0 : -1}
                aria-label={day.toDateString()}
                aria-pressed={isSelected || undefined}
                onClick={() => onPick(day)}
                className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-full text-sm tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
                  isSelected || isEdge
                    ? 'bg-primary font-semibold text-on-primary shadow-sm'
                    : disabled
                      ? 'text-muted/35'
                      : inMonth
                        ? 'text-fg hover:bg-primary-soft'
                        : 'text-muted/70 hover:bg-bg',
                  isToday && !isSelected && !isEdge && 'font-semibold text-primary ring-1 ring-primary/50'
                )}>
                {day.getDate()}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const pad = (value) => String(value).padStart(2, '0');
/** "YYYY-MM-DD" for a local date. */
export const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
