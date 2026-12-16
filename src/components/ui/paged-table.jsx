'use client';

import { DataTable } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import { usePagedRows } from '@/hooks/use-paged-rows';

/** The usual table with its pagination footer, for lists the server does not page. */
export function PagedTable({ rows, ...props }) {
  const paged = usePagedRows(rows);
  return <DataTable {...props} rows={paged.rows} footer={<Pagination className="" pagination={paged.pagination} onPageChange={paged.setPage} onLimitChange={paged.setLimit} />} />;
}
