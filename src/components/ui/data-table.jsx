import { cn } from '@/utils/cn';

/**
 * A plain, accessible table: real <table> markup on tablets and desktops, and one card per
 * row on phones, so nothing needs sideways scrolling. The first column is the card's title,
 * the rest are label/value pairs. It only draws rows it is given; sorting, filtering and
 * paging all happen on the server.
 */
export function DataTable({
  columns,
  rows,
  getKey,
  caption,
  rowClassName,
  footer,
  // The header row stays in view while the page scrolls: under the top bar, or under a page's own
  // one-line filter bar ('below-bar'). Wide screens only, because narrower ones need the sideways
  // scroll, which a sticky header cannot live inside.
  stickyHeader = true,
  // For a table that sits inside a panel: the panel already draws the card around it.
  bare = false,
}) {
  const [titleColumn, ...otherColumns] = columns;
  const detailColumns = otherColumns.filter((column) => !column.hideOnCard && column.key !== 'actions');

  const actions = columns.find(column => column.key === 'actions');

  return (
    <>
      <ul aria-label={caption} className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li
            key={getKey(row)}
            className={cn('rounded-2xl border border-line bg-surface p-4 shadow-sm', rowClassName?.(row))}>
            {titleColumn ? <div className="mb-2 font-medium text-fg">{titleColumn.cell(row)}</div> : null}
            <dl className="space-y-1.5">
              {detailColumns.map((column) => (
                <div key={column.key} className="flex items-center justify-between gap-4 text-sm">
                  <dt className="shrink-0 text-muted">{column.header}</dt>
                  <dd className="min-w-0 text-right text-fg">{column.cell(row)}</dd>
                </div>
              ))}
            </dl>
            {actions && <div className="table-actions mt-4 flex flex-wrap justify-end gap-2 border-t border-line pt-3">{actions.cell(row)}</div>}
          </li>
        ))}
      </ul>

      <div className={cn('hidden md:block', bare ? 'border-t border-line' : 'rounded-2xl border border-line bg-surface shadow-sm')}>
      <div role="region" aria-label={caption} tabIndex={0} className={cn('overflow-x-auto rounded-2xl', stickyHeader && 'xl:overflow-visible')}>
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-line bg-tint text-xs uppercase tracking-wider text-muted">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn('whitespace-nowrap px-3 py-3 font-semibold first:pl-5 last:pr-5', stickyHeader && 'xl:sticky xl:z-10 xl:bg-tint xl:shadow-sm xl:first:rounded-tl-2xl xl:last:rounded-tr-2xl', stickyHeader && (stickyHeader === 'below-bar' ? 'xl:top-30' : 'xl:top-16'), column.align === 'right' && 'text-right', column.className)}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={getKey(row)} className={cn('transition-colors hover:bg-primary-soft/25 focus-within:bg-primary-soft/25', rowClassName?.(row))}>
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn('px-3 py-3.5 align-middle first:pl-5 last:pr-5', column.key === 'actions' && 'table-actions', column.align === 'right' && 'tabular-nums', column.align === 'right' && 'text-right', column.className)}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer ? <div className="border-t border-line px-5 py-3">{footer}</div> : null}
      </div>
      {footer ? <div className="mt-3 md:hidden">{footer}</div> : null}
    </>
  );
}
