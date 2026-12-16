import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { cn } from '@/utils/cn';

export const DEFAULT_PAGE_SIZE = 5;
const PAGE_SIZES = [5, 10, 25, 50, 100].map((size) => ({ value: String(size), label: String(size) }));

/** A page size from a URL or a picker, or the default when it is not one of the offered sizes. */
export const toPageSize = (value) => (PAGE_SIZES.some((size) => size.value === String(value)) ? Number(value) : DEFAULT_PAGE_SIZE);

/** Previous / next with a count and the number of rows per page. */
export function Pagination({
  pagination,
  onPageChange,
  onLimitChange,
  className = 'mt-4',
}) {
  const { page, limit, total, totalPages } = pagination;
  if (total === 0) {
    return null;
  }

  const first = (page - 1) * limit + 1;
  const last = Math.min(page * limit, total);

  return (
    <nav aria-label="Pagination" className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-3', className)}>
      <div className="flex flex-wrap items-center gap-4">
        <p className="text-sm text-muted">
          Showing {first}–{last} of {total}
        </p>
        <div className="flex items-center gap-2 text-sm text-muted">
          <span aria-hidden="true">Rows per page</span>
          <Dropdown label="Rows per page" hideLabel placement="top" className="w-20" value={String(limit)} options={PAGE_SIZES} onChange={(size) => onLimitChange(Number(size))} />
        </div>
      </div>
      <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
        <Button size="sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        <span className="text-sm text-muted">
          Page {page} of {Math.max(totalPages, 1)}
        </span>
        <Button size="sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  );
}
