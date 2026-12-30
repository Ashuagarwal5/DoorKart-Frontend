'use client';

import { DatePicker } from '@/components/ui/date-picker';
import { cn } from '@/utils/cn';

import { shopDay } from './return-labels';

const PRESETS = [
  { key: 'today', label: 'Today', range: () => ({ from: shopDay(0), to: shopDay(0) }) },
  { key: 'week', label: 'Last 7 days', range: () => ({ from: shopDay(-6), to: shopDay(0) }) },
  { key: 'month', label: 'This month', range: () => ({ from: `${shopDay(0).slice(0, 8)}01`, to: shopDay(0) }) },
  { key: 'all', label: 'All time', range: () => ({ from: '', to: '' }) },
];

/** Quick ranges and two dates (shop days); blank dates mean all time. */
export function PeriodPicker({ period, onChange }) {
  const active = PRESETS.find((preset) => {
    const range = preset.range();
    return range.from === period.from && range.to === period.to;
  })?.key;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Quick range" className="flex flex-wrap gap-1 rounded-lg bg-bg p-1">
        {PRESETS.map((preset) => (
          <button
            key={preset.key}
            type="button"
            aria-pressed={active === preset.key}
            onClick={() => onChange(preset.range())}
            className={cn('rounded-md px-2.5 py-1 text-xs font-semibold transition', active === preset.key ? 'bg-primary text-on-primary shadow-sm' : 'text-muted hover:bg-surface hover:text-fg')}>
            {preset.label}
          </button>
        ))}
      </div>
      <DatePicker label="From" labelStyle="inline" className="w-44" value={period.from} max={period.to || undefined} onChange={(from) => onChange({ ...period, from })} placeholder="Any" />
      <DatePicker label="To" labelStyle="inline" className="w-44" value={period.to} min={period.from || undefined} onChange={(to) => onChange({ ...period, to })} placeholder="Any" />
    </div>
  );
}
