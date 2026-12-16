import { PageSkeleton, Skeleton } from '@/components/ui/states';

/** The panel's frame in grey, shown while the session is being checked. */
export function AppSkeleton({ label = 'Loading…' }) {
  return (
    <div className="flex min-h-screen bg-bg">
      <p role="status" className="sr-only">{label}</p>
      <div aria-hidden="true" className="hidden w-64 shrink-0 space-y-3 border-r border-line bg-surface p-4 lg:block">
        <Skeleton className="mb-6 h-10 w-36" />
        {Array.from({ length: 9 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-full rounded-lg" />
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div aria-hidden="true" className="flex h-16 items-center justify-between border-b border-line bg-surface px-5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-9 w-32" />
        </div>
        <div className="p-4 sm:p-5">
          <PageSkeleton />
        </div>
      </div>
    </div>
  );
}
