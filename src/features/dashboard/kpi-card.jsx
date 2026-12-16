import Link from 'next/link';
import { useId } from 'react';

import { Icon } from '@/components/ui/icons';
import { cn } from '@/utils/cn';

const WIDTH = 100;
const HEIGHT = 40;

/** Each figure has its own colour, carried by its icon, its trend line and its top edge. */
const TONES = {
  primary: { text: 'text-primary', icon: 'bg-primary text-on-primary', edge: 'from-primary', wash: 'from-primary-soft/70' },
  success: { text: 'text-success', icon: 'bg-success text-white', edge: 'from-success', wash: 'from-success-soft/70' },
  warning: { text: 'text-warning', icon: 'bg-warning text-white', edge: 'from-warning', wash: 'from-warning-soft/70' },
};

/** The trend as a small filled line beside the figure, ending in a dot on today. */
function Spark({ values, className }) {
  const gradient = useId();
  const top = Math.max(...values, 0);
  const flat = top === 0;
  const points = values.map((value, index) => [
    (index * (WIDTH - 4)) / Math.max(1, values.length - 1),
    flat ? HEIGHT - 6 : HEIGHT - 6 - (value / top) * (HEIGHT - 12),
  ]);
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lastX, lastY] = points[points.length - 1];
  return (
    <span aria-hidden="true" className={cn('relative mr-1 block h-8 w-24 shrink-0', className)}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="h-full w-full">
        <defs>
          <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        {flat ? null : <polygon points={`0,${HEIGHT} ${line} ${lastX},${HEIGHT}`} fill={`url(#${gradient})`} />}
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={flat ? '4 4' : undefined} opacity={flat ? 0.45 : 1} vectorEffect="non-scaling-stroke" />
      </svg>
      {/* Drawn outside the stretched drawing so it stays round at any card width. */}
      <span className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current ring-2 ring-current/20" style={{ left: `${(lastX / WIDTH) * 100}%`, top: `${(lastY / HEIGHT) * 100}%` }} />
    </span>
  );
}

const CHANGE = { up: 'bg-success-soft text-success', down: 'bg-warning-soft text-warning', same: 'bg-bg text-muted' };
const ARROW = { up: 'trendUp', down: 'trendDown' };

/** A headline figure, how it compares with the period before, and the line that led to it. */
export function KpiCard({ label, value, icon, trend, change, href, featured, tone = 'primary' }) {
  const colors = TONES[tone];
  const body = (
    <>
      {featured ? (
        <>
          <span aria-hidden="true" className="absolute -right-10 -top-14 h-28 w-28 rounded-full bg-white/10 blur-2xl" />
          <span aria-hidden="true" className="absolute -bottom-16 -left-10 h-24 w-24 rounded-full bg-black/15 blur-2xl" />
        </>
      ) : (
        <>
          <span aria-hidden="true" className={cn('absolute inset-x-0 top-0 h-1 bg-linear-to-r to-transparent', colors.edge)} />
          <span aria-hidden="true" className={cn('absolute -right-12 -top-16 h-28 w-28 rounded-full bg-radial to-transparent to-70%', colors.wash)} />
        </>
      )}

      <span className="relative flex items-center gap-2.5">
        <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', featured ? 'bg-white/15 text-white ring-1 ring-white/25' : colors.icon)}>
          <Icon name={icon} className="h-4 w-4" />
        </span>
        <span className={cn('truncate text-sm font-medium', featured ? 'text-white/85' : 'text-muted')}>{label}</span>
      </span>

      <span className="relative mt-3 flex items-end justify-between gap-3">
        <span className={cn('truncate text-2xl font-bold leading-none tracking-tight tabular-nums', featured ? 'text-white' : 'text-fg')}>{value}</span>
        <Spark values={trend} className={featured ? 'text-white' : colors.text} />
      </span>

      <span className={cn('relative mt-3 inline-flex max-w-full items-center gap-1.5 self-start rounded-full px-2 py-0.5 text-[11px] font-semibold', featured ? 'bg-white/15 text-white' : CHANGE[change.direction])}>
        {ARROW[change.direction] ? <Icon name={ARROW[change.direction]} className="h-3 w-3" /> : null}
        <span className="truncate">{change.text}</span>
      </span>
    </>
  );

  const classes = cn(
    'relative isolate flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border p-4',
    featured
      ? 'border-white/10 bg-linear-to-br from-[#0a2a8a] via-primary to-[#2563eb] shadow-[0_10px_24px_-14px_rgb(21_80_216/0.6)]'
      : 'border-line/70 bg-surface shadow-[0_1px_2px_rgb(19_23_34/0.05),0_10px_24px_-18px_rgb(19_23_34/0.25)]'
  );
  return href ? (
    <Link href={href} className={cn(classes, 'transition duration-200 hover:-translate-y-0.5 hover:shadow-lg motion-reduce:transform-none motion-reduce:transition-none')}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}
