import Link from 'next/link';

import { Icon } from '@/components/ui/icons';
import { cn } from '@/utils/cn';

/** One headline number. With `href` the whole card is a link to the relevant list. */
export function MetricCard({
  label,
  value,
  hint,
  href,
  tone = 'neutral',
  icon,
}) {
  const body = (
    <span className="flex items-start gap-3">
      {icon ? (
        <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', tone === 'success' ? 'bg-success-soft text-success' : tone === 'warning' ? 'bg-warning-soft text-warning' : 'bg-primary-soft text-primary')}>
          <Icon name={icon} />
        </span>
      ) : null}
      <span className="min-w-0">
        <span className="block text-sm font-medium text-muted">{label}</span>
        <span className={cn('block text-2xl font-bold tabular-nums', tone === 'warning' ? 'text-warning' : 'text-fg')}>{value}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
    </span>
  );

  const classes = 'block rounded-2xl border border-line bg-surface p-4 shadow-sm';
  return href ? (
    <Link href={href} className={cn(classes, 'transition-colors hover:border-primary')}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}
