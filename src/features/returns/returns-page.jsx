'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Dropdown } from '@/components/ui/dropdown';
import { TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination, toPageSize } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { StatCard } from '@/components/ui/stat-card';
import { CardsSkeleton, EmptyState, QueryView } from '@/components/ui/states';
import { useApiQuery } from '@/hooks/use-api-query';
import { useUrlParams } from '@/hooks/use-url-params';
import { fetchReconciliation, fetchReturns, fetchReturnsSummary } from '@/services/api/returns-api';
import { formatDateTime } from '@/utils/date';
import { formatCurrency } from '@/utils/money';
import { RETURN_KIND_LABEL, RETURN_STATUS_LABEL, RETURN_STATUS_TONE } from './return-labels';

const STATUSES = ['REQUESTED', 'APPROVED', 'COMPLETED', 'REJECTED'];
const oneOf = (value, allowed) => (allowed.includes(value) ? value : undefined);

/** What the shop has to do next for a case, in one line. */
const NEXT_STEP = {
  REQUESTED: 'Review it and approve or reject',
  APPROVED: 'Hand the cash back, then record the receipt',
  COMPLETED: 'Done',
  REJECTED: 'Closed with no refund',
};

const COLUMNS = [
  {
    key: 'order',
    header: 'Order',
    cell: (row) => (
      <div>
        <Link href={`/orders/${row.orderId}#returns`} className="font-semibold text-primary hover:underline">{row.order.orderNumber}</Link>
        {row.order.customerId ? (
          <Link href={`/customers/${row.order.customerId}`} className="block text-xs text-muted hover:text-primary hover:underline">{row.order.customerName}</Link>
        ) : <span className="block text-xs text-muted">{row.order.customerName}</span>}
      </div>
    ),
  },
  {
    key: 'case',
    header: 'Case',
    cell: (row) => (
      <div>
        <Badge tone={RETURN_STATUS_TONE[row.status]}>{RETURN_STATUS_LABEL[row.status]}</Badge>
        <p className="mt-1 text-xs text-muted">{RETURN_KIND_LABEL[row.kind]}</p>
      </div>
    ),
  },
  { key: 'reason', header: 'Reason', cell: (row) => <p className="max-w-xs break-words text-sm">{row.reason}</p> },
  {
    key: 'amount',
    header: 'Refund',
    align: 'right',
    cell: (row) => (
      <div className="whitespace-nowrap">
        <p className="font-bold text-fg">{formatCurrency(row.approvedAmountPaise ?? row.requestedAmountPaise)}</p>
        <p className="text-xs text-muted">{row.approvedAmountPaise === null ? 'Asked for' : row.status === 'COMPLETED' ? 'Paid back' : 'Approved'}</p>
      </div>
    ),
  },
  {
    key: 'next',
    header: 'Next step',
    className: 'hidden lg:table-cell',
    cell: (row) => (
      <div className="text-xs">
        <p className="text-muted">{NEXT_STEP[row.status]}</p>
        {row.payoutReference ? <p className="mt-0.5 text-fg">Receipt {row.payoutReference}{row.completedAt ? ` · ${formatDateTime(row.completedAt)}` : ''}</p> : null}
      </div>
    ),
  },
  { key: 'created', header: 'Requested', className: 'hidden xl:table-cell', cell: (row) => <span className="whitespace-nowrap text-xs text-muted">{formatDateTime(row.createdAt)}</span> },
  {
    key: 'actions',
    header: 'Actions',
    align: 'right',
    cell: (row) => (
      <Link href={`/orders/${row.orderId}#returns`} className="inline-flex min-h-8 items-center rounded-md border border-line bg-surface px-3 text-xs font-semibold text-fg hover:bg-primary-soft">
        {row.status === 'REQUESTED' || row.status === 'APPROVED' ? 'Handle' : 'View'}
      </Link>
    ),
  },
];

export function ReturnsPage() {
  const url = useUrlParams();
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [period, setPeriod] = useState({ from: '', to: '' });
  const filters = {
    page: url.page,
    limit: toPageSize(url.get('limit')),
    status: oneOf(url.get('status'), STATUSES),
    kind: oneOf(url.get('kind'), Object.keys(RETURN_KIND_LABEL)),
    search: url.get('search') || undefined,
  };
  const summary = useApiQuery('returns-summary', fetchReturnsSummary);
  const query = useApiQuery(`returns:${JSON.stringify(filters)}`, () => fetchReturns(filters));
  const cash = useApiQuery(`cash:${period.from}:${period.to}`, () => fetchReconciliation(period.from, period.to));
  const stats = summary.data;
  const hasFilters = Boolean(filters.status || filters.kind || filters.search);

  return (
    <>
      <PageHeader title="Returns & refunds" description="Cases are recorded from a delivered order. Here you see them all, with what each one still needs." />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="All cases" icon="returns" value={stats?.total} loading={!stats} active={!filters.status} onClick={() => url.set({ status: '' })} />
        <StatCard label="Needs review" icon="bell" tone="warning" value={stats?.requested} loading={!stats} active={filters.status === 'REQUESTED'} onClick={() => url.set({ status: 'REQUESTED' })} />
        <StatCard label="Refund to pay" icon="rupee" tone="warning" value={stats?.approved} loading={!stats} active={filters.status === 'APPROVED'} onClick={() => url.set({ status: 'APPROVED' })} />
        <StatCard label="Refunded" icon="check" tone="success" value={stats?.completed} loading={!stats} active={filters.status === 'COMPLETED'} onClick={() => url.set({ status: 'COMPLETED' })} />
        <StatCard label="Rejected" icon="close" tone="neutral" value={stats?.rejected} loading={!stats} active={filters.status === 'REJECTED'} onClick={() => url.set({ status: 'REJECTED' })} />
      </div>
      {stats ? (
        <p className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
          <span>Approved, still to hand back <strong className="text-fg">{formatCurrency(stats.awaitingPayoutPaise)}</strong></span>
          <span>Refunded so far <strong className="text-fg">{formatCurrency(stats.refundedPaise)}</strong></span>
        </p>
      ) : null}

      <div className="mb-4 rounded-2xl border border-line bg-surface p-4 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <SearchInput key={searchResetKey} label="Search cases" placeholder="Order, customer, reason or receipt" defaultValue={filters.search ?? ''} onSearch={(search) => url.set({ search }, { replace: true })} className="w-full" />
          </div>
          <Dropdown label="Status" value={filters.status ?? ''} onChange={(value) => url.set({ status: value })}
            options={[{ value: '', label: 'All statuses' }, ...STATUSES.map((value) => ({ value, label: RETURN_STATUS_LABEL[value] }))]} />
          <Dropdown label="Type" value={filters.kind ?? ''} onChange={(value) => url.set({ kind: value })}
            options={[{ value: '', label: 'All types' }, ...Object.entries(RETURN_KIND_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
        {hasFilters ? (
          <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
            <span className="text-xs text-muted">Filters on.</span>
            <Button variant="ghost" onClick={() => { setSearchResetKey((key) => key + 1); url.set({ status: '', kind: '', search: '' }); }}>Clear all</Button>
          </div>
        ) : null}
      </div>

      <QueryView query={query}>
        {(data) => data.items.length === 0 ? (
          <EmptyState icon="returns" title={hasFilters ? 'No cases match' : 'No returns or refunds yet'} message={hasFilters ? 'Try a different status or search.' : 'Open a delivered order and use Returns & refunds to record one.'} />
        ) : (
          <DataTable
            caption="Return and refund cases"
            columns={COLUMNS}
            rows={data.items}
            getKey={(row) => row.id}
            footer={<Pagination className="" pagination={data.pagination} onPageChange={(page) => url.set({ page })} onLimitChange={(limit) => url.set({ limit: String(limit) })} />}
          />
        )}
      </QueryView>

      <div className="mt-6">
        <Card title="Cash reconciliation">
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <TextField label="From (collection or payout date)" type="date" value={period.from} max={period.to || undefined} onChange={(event) => setPeriod({ ...period, from: event.target.value })} />
            <TextField label="To (inclusive)" type="date" value={period.to} min={period.from || undefined} onChange={(event) => setPeriod({ ...period, to: event.target.value })} />
          </div>
          <QueryView query={cash} skeleton={<CardsSkeleton count={4} />}>
            {(data) => (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Cash collected in period', data.collectedPaise],
                  ['Cash refunded in period', data.refundedPaise],
                  ['Net cash movement', data.netCashMovementPaise],
                  ['Approved, awaiting payout (all dates)', data.approvedAwaitingPaise],
                ].map(([label, amount]) => (
                  <div key={label}>
                    <p className="text-sm text-muted">{label}</p>
                    <p className="text-xl font-semibold">{formatCurrency(amount)}</p>
                  </div>
                ))}
              </div>
            )}
          </QueryView>
          <p className="mt-3 flex items-start gap-1.5 text-xs text-muted">
            <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Blank dates mean all time. A payout may relate to an earlier sale, so the net can be negative. These are cash movements, not profit.
          </p>
        </Card>
      </div>
    </>
  );
}
