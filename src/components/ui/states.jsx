import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { describeApiError } from '@/services/api/api-error';
import { cn } from '@/utils/cn';

export function Skeleton({ className }) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-md bg-line', className)} />;
}

const BAR_WIDTHS = ['w-24', 'w-16', 'w-28', 'w-20'];

/** A list page's table: header strip, rows with a picture and values, and the pagination footer. */
export function TableSkeleton({ rows = 5, columns = 5 }) {
  return (
    <div role="status" aria-label="Loading" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
      <div className="flex items-center gap-6 border-b border-line bg-tint px-5 py-3.5">
        {Array.from({ length: columns }, (_, index) => (
          <Skeleton key={index} className={cn('h-3 flex-1', index > 1 && 'hidden sm:block')} />
        ))}
      </div>
      <div className="divide-y divide-line">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex items-center gap-6 px-5 py-4">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-4/5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
            {Array.from({ length: columns - 1 }, (_, column) => (
              <div key={column} className={cn('flex-1', column > 0 && 'hidden sm:block')}>
                <Skeleton className={cn('h-3.5', BAR_WIDTHS[(row + column) % BAR_WIDTHS.length], 'max-w-full')} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-3">
        <Skeleton className="h-9 w-56 max-w-full" />
        <Skeleton className="h-9 w-48 max-w-full" />
      </div>
    </div>
  );
}

/** Metric cards: an icon square beside a label and a number. */
export function CardsSkeleton({ count = 8 }) {
  return (
    <div role="status" aria-label="Loading" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm">
          <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-3.5 w-2/3" />
            <Skeleton className="h-6 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A few lines of text, for a small panel inside a page. */
export function TextSkeleton({ lines = 3 }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-2.5">
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} className={cn('h-4', index % 2 ? 'w-1/2' : 'w-3/4')} />
      ))}
    </div>
  );
}

function CardSkeleton({ children }) {
  return (
    <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <Skeleton className="h-4 w-32" />
      {children}
    </div>
  );
}

/** A record's page: a wide column of content beside a column of facts. */
export function DetailSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="grid items-start gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <CardSkeleton><Skeleton className="h-16 w-full" /></CardSkeleton>
        <CardSkeleton>{[0, 1, 2].map((row) => <Skeleton key={row} className="h-12 w-full" />)}</CardSkeleton>
      </div>
      <div className="space-y-6">
        {[0, 1].map((card) => (
          <CardSkeleton key={card}>{[0, 1, 2].map((row) => <Skeleton key={row} className="h-4 w-full" />)}</CardSkeleton>
        ))}
      </div>
    </div>
  );
}

/** A form: labelled boxes and the save button. */
export function FormSkeleton({ fields = 4 }) {
  return (
    <div role="status" aria-label="Loading">
      <CardSkeleton>
        {Array.from({ length: fields }, (_, index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
        <Skeleton className="h-10 w-32" />
      </CardSkeleton>
    </div>
  );
}

/** A whole list page: title, filter bar and table. */
export function PageSkeleton({ columns }) {
  return (
    <div className="space-y-5">
      <div aria-hidden="true" className="space-y-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div aria-hidden="true" className="flex flex-wrap gap-3">
        <Skeleton className="h-10 w-72 max-w-full" />
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-10 w-40" />
      </div>
      <TableSkeleton columns={columns} />
    </div>
  );
}

export function EmptyState({ title, message, action, icon }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
      {icon ? (
        <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <Icon name={icon} className="h-7 w-7" />
        </span>
      ) : null}
      <p className="font-medium text-fg">{title}</p>
      {message ? <p className="mx-auto mt-1 max-w-md text-sm text-muted">{message}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div role="alert" className="rounded-xl border border-danger/30 bg-danger-soft px-6 py-8 text-center">
      <Icon name="alert" className="mx-auto mb-2 h-8 w-8 text-danger" />
      <p className="font-medium text-danger">
        {error.isConnectionProblem ? 'Cannot reach the server' : 'Something went wrong'}
      </p>
      <p className="mx-auto mt-1 max-w-md text-sm text-fg">{describeApiError(error)}</p>
      {onRetry ? (
        <Button className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Gives every page the same four states: loading, error (with retry), empty, and success.
 * While a reload is running the previous data stays on screen, slightly dimmed.
 */
export function QueryView({ query, skeleton, empty, children }) {
  if (query.status === 'loading') {
    return <>{skeleton ?? <TableSkeleton />}</>;
  }
  if (query.status === 'error') {
    return <ErrorState error={query.error} onRetry={query.reload} />;
  }

  const emptyState = empty?.(query.data) ?? null;
  if (emptyState) {
    return <>{emptyState}</>;
  }
  return (
    <div className={cn('transition-opacity', query.isRefreshing && 'opacity-60')} aria-busy={query.isRefreshing}>
      {children(query.data)}
    </div>
  );
}
