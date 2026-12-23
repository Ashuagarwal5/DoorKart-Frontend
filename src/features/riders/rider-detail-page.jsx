'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { DatePicker } from '@/components/ui/date-picker';
import { Icon } from '@/components/ui/icons';
import { Pagination, toPageSize } from '@/components/ui/pagination';
import { DetailSkeleton, QueryView, TableSkeleton } from '@/components/ui/states';
import { OrderStatusBadge } from '@/components/ui/status-badge';
import { useToast } from '@/components/ui/toast';
import { CASH_ENTRY_LABEL } from '@/constants/payments';
import { useAdmin } from '@/features/auth/auth-context';
import { PhoneUpdates } from '@/features/riders/phone-updates';
import { CorrectionDialog, HandoverDialog } from '@/features/riders/rider-cash-dialogs';
import { useApiQuery } from '@/hooks/use-api-query';
import { useUrlParams } from '@/hooks/use-url-params';
import { getErrorMessage } from '@/services/api/api-error';
import { downloadRiderHistory, fetchRider, fetchRiderHistory, fetchRiderLedger } from '@/services/api/riders-api';
import { cn } from '@/utils/cn';
import { formatDateTime, formatDayKey, shopDayKey } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const GOODS_STAGE = { WAITING: 'Waiting for a day', PICKUP_SCHEDULED: 'Scheduled', PICKED_UP: 'Picked up', RECEIVED: 'At the shop', NOT_NEEDED: 'No goods', WITH_CUSTOMER: 'Left with customer' };

/** One rider: the cash they hold, what is open, what they did in a period, and every cash entry. */
export function RiderDetailPage() {
  const { id } = useParams();
  const rider = useApiQuery(`rider:${id}`, (signal) => fetchRider(id, signal));
  return (
    <QueryView query={rider} skeleton={<DetailSkeleton />}>
      {(data) => <RiderDetail rider={data} reload={rider.reload} />}
    </QueryView>
  );
}

function RiderDetail({ rider, reload }) {
  const admin = useAdmin();
  const [dialog, setDialog] = useState(null);
  const [ledgerKey, setLedgerKey] = useState(0);
  const refresh = () => {
    reload();
    setLedgerKey((key) => key + 1);
  };
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <Link href="/riders" aria-label="All riders" title="All riders" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:border-primary hover:text-primary">
            <Icon name="arrowLeft" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-words text-2xl font-bold tracking-tight text-fg">{rider.name}</h1>
              <Badge tone={rider.isActive ? 'success' : 'neutral'}>{rider.isActive ? 'Active' : 'Inactive'}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted">{rider.email} · {rider.lastLoginAt ? `last signed in ${formatDateTime(rider.lastLoginAt)}` : 'never signed in'}</p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-line bg-surface p-4 shadow-sm md:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Cash in hand</p>
          <p className={cn('mt-1 text-3xl font-bold tabular-nums', rider.cashInHandPaise > 0 ? 'text-warning' : rider.cashInHandPaise < 0 ? 'text-danger' : 'text-fg')}>{formatCurrency(rider.cashInHandPaise)}</p>
          <p className="mt-1 text-sm text-muted">
            {rider.cashInHandPaise < 0
              ? 'Below zero: the rider paid out more than they collected (for example a refund from their own pocket). The shop owes them this.'
              : rider.lastHandover
                ? `Last handed in ${formatCurrency(rider.lastHandover.amountPaise)} on ${formatDateTime(rider.lastHandover.happenedAt)}, to ${rider.lastHandover.recordedByName}.`
                : 'No cash handed in yet.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" className="gap-1.5" disabled={rider.cashInHandPaise <= 0} onClick={() => setDialog('handover')}>
              <Icon name="cash" className="h-4 w-4" /> Record cash handed in
            </Button>
            {admin.role === 'SUPER_ADMIN' ? (
              <Button className="gap-1.5" onClick={() => setDialog('correction')}>
                <Icon name="edit" className="h-4 w-4" /> Correct the balance
              </Button>
            ) : null}
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Open work</p>
          <dl className="mt-2 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Deliveries</dt>
              <dd>{rider.openDeliveries > 0 ? <Link href={`/orders?rider=${rider.id}`} className="font-semibold text-primary hover:underline">{rider.openDeliveries} open</Link> : <span className="text-muted">None</span>}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Pickups</dt>
              <dd className={rider.openPickups > 0 ? 'font-semibold text-fg' : 'text-muted'}>{rider.openPickups > 0 ? `${rider.openPickups} open` : 'None'}</dd>
            </div>
          </dl>
          {rider.openDeliveries + rider.openPickups > 0 ? <p className="mt-3 text-xs text-muted">Move open work to another rider before switching this account off.</p> : null}
        </div>
      </div>

      <PhoneUpdates rider={rider} onSettled={refresh} />
      <RiderPeriod rider={rider} />
      <CashEntries key={ledgerKey} riderId={rider.id} />

      <HandoverDialog rider={rider} open={dialog === 'handover'} onClose={() => setDialog(null)} onDone={refresh} />
      <CorrectionDialog rider={rider} open={dialog === 'correction'} onClose={() => setDialog(null)} onDone={refresh} />
    </div>
  );
}

/** What the rider did between two shop days, with the same figures as the Excel download. */
function RiderPeriod({ rider }) {
  const url = useUrlParams();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const today = shopDayKey();
  const from = DAY.test(url.get('from')) ? url.get('from') : today;
  const to = DAY.test(url.get('to')) && url.get('to') >= from ? url.get('to') : from;
  const query = useApiQuery(`rider-history:${rider.id}:${from}:${to}`, (signal) => fetchRiderHistory(rider.id, { from, to }, signal));

  const download = async () => {
    setBusy(true);
    try {
      await downloadRiderHistory(rider.id, { from, to });
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="period-title" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="period-title" className="text-lg font-bold text-fg">Work and cash</h2>
          <p className="text-sm text-muted">{from === to ? formatDayKey(from) : `${formatDayKey(from)} to ${formatDayKey(to)}`}</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <DatePicker label="From" labelStyle="filter" className="w-40" value={from} max={to} clearable={false} onChange={(day) => url.set({ from: day }, { replace: true })} />
          <DatePicker label="To" labelStyle="filter" className="w-40" value={to} min={from} clearable={false} onChange={(day) => url.set({ to: day }, { replace: true })} />
          <Button className="gap-1.5" loading={busy} onClick={download}>
            <Icon name="download" className="h-4 w-4" /> Excel
          </Button>
        </div>
      </div>
      <QueryView query={query} skeleton={<TableSkeleton rows={3} columns={5} />}>
        {(history) => <PeriodBody history={history} />}
      </QueryView>
    </section>
  );
}

function PeriodBody({ history }) {
  const { cash } = history;
  const figures = [
    ['Held at the start', cash.openingPaise],
    ['Collected', cash.collectedPaise],
    ['Refunds handed out', cash.refundsPaidPaise],
    ['Handed to the shop', cash.handedOverPaise],
    ['Corrections', cash.correctionsPaise],
    ['Held at the end', cash.closingPaise],
  ];
  const deliveryColumns = [
    { key: 'order', header: 'Order', cell: (row) => <Link href={`/orders/${row.id}`} className="font-mono text-[13px] font-semibold text-primary hover:underline">{row.orderNumber}</Link> },
    { key: 'status', header: 'Status', cell: (row) => <OrderStatusBadge status={row.orderStatus} /> },
    { key: 'customer', header: 'Customer', cell: (row) => <span>{row.customerName}<span className="text-muted"> · {row.area}</span></span> },
    { key: 'total', header: 'Total', align: 'right', cell: (row) => formatCurrency(row.grandTotalPaise) },
    { key: 'due', header: 'Still due', align: 'right', cell: (row) => (row.amountDuePaise > 0 ? <span className="font-semibold text-warning">{formatCurrency(row.amountDuePaise)}</span> : <span className="text-muted">—</span>) },
    {
      key: 'when',
      header: 'What happened',
      cell: (row) =>
        row.failedReason ? (
          <span className="text-danger">Failed {formatDateTime(row.failedAt)}: {row.failedReason}</span>
        ) : row.deliveredAt ? (
          <span>Delivered {formatDateTime(row.deliveredAt)}</span>
        ) : (
          <span className="text-muted">Given {formatDateTime(row.riderAssignedAt)}</span>
        ),
    },
  ];
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {figures.map(([label, value], index) => (
          <div key={label} className={cn('rounded-xl bg-surface px-3 py-2 ring-1 ring-line', index === figures.length - 1 && 'ring-primary')}>
            <dt className="text-[11px] font-medium text-muted">{label}</dt>
            <dd className="text-lg font-bold tabular-nums text-fg">{formatCurrency(value)}</dd>
          </div>
        ))}
      </dl>

      <Card title={`Deliveries (${history.deliveries.length})`}>
        {history.deliveries.length === 0 ? <p className="text-sm text-muted">No deliveries in this period.</p> : <DataTable bare stickyHeader={false} caption="Deliveries" columns={deliveryColumns} rows={history.deliveries} getKey={(row) => row.id} />}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title={`Pickups (${history.pickups.length})`}>
          {history.pickups.length === 0 ? (
            <p className="text-sm text-muted">No pickups in this period.</p>
          ) : (
            <ul className="divide-y divide-line">
              {history.pickups.map((row) => (
                <li key={row.id} className="py-2 text-sm">
                  <p className="font-semibold text-fg">
                    <span className="font-mono">{row.reference}</span> <span className="font-normal text-muted">· order {row.order.orderNumber} · {row.order.customerName}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {GOODS_STAGE[row.goodsStage] ?? row.goodsStage}
                    {row.pickedUpAt ? ` ${formatDateTime(row.pickedUpAt)}` : row.pickupScheduledFor ? ` for ${formatDateTime(row.pickupScheduledFor)}` : ''}
                    {row.pickupAttempts > 1 ? ` · ${row.pickupAttempts} attempts` : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={`Moved to or from this rider (${history.moves.length})`}>
          {history.moves.length === 0 ? (
            <p className="text-sm text-muted">No moves in this period.</p>
          ) : (
            <ol className="space-y-2.5 border-l-2 border-line pl-4">
              {history.moves.map((move) => (
                <li key={move.id} className="text-sm">
                  <p className="text-fg">{move.task}: {move.from ?? 'nobody'} → {move.to ?? 'nobody'}</p>
                  <p className="text-[11px] text-muted">{move.assignedByName} · {formatDateTime(move.createdAt)}</p>
                  {move.reason ? <p className="text-xs text-muted">{move.reason}</p> : null}
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}

/** Every cash entry, newest first. Permanent: corrections are new entries, never edits. */
function CashEntries({ riderId }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(() => toPageSize(''));
  const query = useApiQuery(`rider-ledger:${riderId}:${page}:${limit}`, (signal) => fetchRiderLedger(riderId, { page, limit }, signal));
  const columns = [
    { key: 'when', header: 'When', cell: (entry) => <span className="whitespace-nowrap">{formatDateTime(entry.happenedAt)}</span> },
    { key: 'type', header: 'Entry', cell: (entry) => CASH_ENTRY_LABEL[entry.type] ?? entry.type },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      cell: (entry) => <span className={cn('font-semibold tabular-nums', entry.amountPaise > 0 ? 'text-success' : 'text-warning')}>{entry.amountPaise > 0 ? '+' : '−'}{formatCurrency(Math.abs(entry.amountPaise))}</span>,
    },
    {
      key: 'about',
      header: 'For',
      cell: (entry) =>
        entry.order ? <Link href={`/orders/${entry.order.id}`} className="font-mono text-[13px] text-primary hover:underline">{entry.order.orderNumber}</Link> : entry.returnReference ?? <span className="text-muted">—</span>,
    },
    { key: 'note', header: 'Note', cell: (entry) => <span className="text-muted">{entry.note ?? '—'}</span> },
    { key: 'by', header: 'Recorded by', cell: (entry) => entry.recordedByName },
  ];
  return (
    <section aria-labelledby="ledger-title" className="space-y-3">
      <div>
        <h2 id="ledger-title" className="text-lg font-bold text-fg">Cash entries</h2>
        <p className="text-sm text-muted">Every rupee in and out of this rider&apos;s hands. Entries are permanent; a mistake is fixed with a correction.</p>
      </div>
      <QueryView
        query={query}
        skeleton={<TableSkeleton rows={4} columns={5} />}
        empty={(data) => (data.items.length === 0 ? <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">No cash entries yet.</p> : null)}>
        {(data) => (
          <DataTable
            caption="Cash entries"
            stickyHeader={false}
            columns={columns}
            rows={data.items}
            getKey={(entry) => entry.id}
            footer={<Pagination className="" pagination={data.pagination} onPageChange={setPage} onLimitChange={(next) => { setLimit(toPageSize(next)); setPage(1); }} />}
          />
        )}
      </QueryView>
    </section>
  );
}
