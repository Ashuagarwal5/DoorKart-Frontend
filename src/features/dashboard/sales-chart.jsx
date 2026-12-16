'use client';

import { useState } from 'react';

import { DashboardCard } from '@/features/dashboard/dashboard-card';
import { dayLabels, niceMax } from '@/features/dashboard/dashboard-math';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/money';

const METRICS = [
  { key: 'revenuePaise', label: 'Revenue', format: formatCurrency },
  { key: 'collectedPaise', label: 'Cash collected', format: formatCurrency },
  { key: 'orders', label: 'Orders', format: String },
];
const RANGES = [7, 30];

function Toggle({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-lg bg-bg p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn('rounded-md px-2.5 py-1 text-xs font-semibold transition-colors', value === option.value ? 'bg-surface text-primary shadow-sm' : 'text-muted hover:text-fg')}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** One bar per shop day. One measure at a time, so there is only ever one scale. */
export function SalesChart({ days, className }) {
  const [metricKey, setMetricKey] = useState('revenuePaise');
  const [range, setRange] = useState(7);
  const metric = METRICS.find((item) => item.key === metricKey);
  const shown = days.slice(-range);
  const values = shown.map((day) => day[metricKey]);
  const total = values.reduce((sum, value) => sum + value, 0);
  const top = niceMax(Math.max(0, ...values));

  return (
    <DashboardCard className={className} title="Sales trend" subtitle="By day, India time" action={<Toggle label="Period" value={range} onChange={setRange} options={RANGES.map((size) => ({ value: size, label: `${size} days` }))} />}>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-3xl font-semibold tracking-tight text-fg">{metric.format(total)}</p>
          <p className="text-sm text-muted">{metric.label} in the last {range} days</p>
        </div>
        <Toggle label="Measure" value={metricKey} onChange={setMetricKey} options={METRICS.map(({ key, label }) => ({ value: key, label }))} />
      </div>

      <div aria-hidden="true" className="flex flex-1 gap-3">
        <div className="flex flex-col justify-between pb-6 text-right text-[11px] tabular-nums text-muted">
          {[top, top / 2, 0].map((tick) => (
            <span key={tick} className="leading-none">{metric.format(tick)}</span>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-52 flex-1">
            <div className="absolute inset-0 flex flex-col justify-between">
              <span className="border-t border-dashed border-line" />
              <span className="border-t border-dashed border-line" />
              <span className="border-t border-line" />
            </div>
            <div className="absolute inset-0 flex items-stretch gap-0.5">
              {shown.map((day, index) => (
                <div key={day.day} className="group relative flex flex-1 items-end justify-center hover:bg-primary-soft/30">
                  <span
                    style={{ height: `${(day[metricKey] / top) * 100}%` }}
                    className={cn('w-full max-w-9 rounded-t-md transition-[height] duration-300 group-hover:bg-primary', index === shown.length - 1 ? 'bg-primary' : 'bg-primary/45', day[metricKey] > 0 && 'min-h-1')}
                  />
                  <span
                    className={cn(
                      'pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-lg bg-fg px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block',
                      // Kept inside the card at both ends of the chart.
                      index < shown.length / 4 ? 'left-0' : index >= (shown.length * 3) / 4 ? 'right-0' : ''
                    )}>
                    <span className="block text-white/70">{dayLabels(day.day).long}</span>
                    <span className="block text-sm font-bold">{metric.format(day[metricKey])}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2 flex h-4 gap-0.5 text-[11px] text-muted">
            {shown.map((day, index) => {
              const isToday = index === shown.length - 1;
              const labelled = range === 7 || (shown.length - 1 - index) % 5 === 0;
              return (
                <span key={day.day} className={cn('flex min-w-0 flex-1 justify-center whitespace-nowrap', isToday && 'font-bold text-fg')}>
                  {labelled ? (isToday ? 'Today' : range === 7 ? dayLabels(day.day).weekday : dayLabels(day.day).short) : ''}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <table className="sr-only">
        <caption>{metric.label} by day</caption>
        <tbody>
          {shown.map((day) => (
            <tr key={day.day}>
              <th scope="row">{dayLabels(day.day).long}</th>
              <td>{metric.format(day[metricKey])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </DashboardCard>
  );
}
