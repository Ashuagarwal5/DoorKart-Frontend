'use client';

import { useState } from 'react';

import { DEFAULT_PAGE_SIZE } from '@/components/ui/pagination';

/** Pages a list the server returns in one piece, in the shape the Pagination control reads. */
export function usePagedRows(rows) {
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [requested, setPage] = useState(1);
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  // A filter can shrink the list under the current page, so the page is clamped, not reset.
  const page = Math.min(requested, totalPages);
  return { rows: rows.slice((page - 1) * limit, page * limit), pagination: { page, limit, total, totalPages }, setPage, setLimit: (size) => { setLimit(size); setPage(1); } };
}
