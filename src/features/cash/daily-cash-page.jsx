'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { DatePicker } from '@/components/ui/date-picker';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { CardsSkeleton, QueryView } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { PAYMENT_METHOD_LABEL } from '@/constants/payments';
import { useApiQuery } from '@/hooks/use-api-query';
import { useUrlParams } from '@/hooks/use-url-params';
import { getErrorMessage } from '@/services/api/api-error';
import { downloadDailyCash, fetchDailyCash } from '@/services/api/riders-api';
import { cn } from '@/utils/cn';
import { formatDayKey, shopDayKey } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One shop day of money, for closing the day: what came in by each method, the counter's cash apart from the
 * riders', what went back, and each rider's balance carried from the day before. The Excel download has the
 * same figures plus every payment, rider entry and refund behind them.
 */
export function DailyCashPage() {
  const url = useUrlParams();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const today = shopDayKey();
  const day = DAY.test(url.get('date')) && url.get('date') <= today ? url.get('date') : today;
  const query = useApiQuery(`daily-cash:${day}`, (signal) => fetchDailyCash(day, signal));

  const download = async () => {
    setBusy(true);
    try {
      await downloadDailyCash(day);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Daily cash"
        description="Close the day: money in by method, cash at the counter and with riders, and what went back."
        actions={
          <>
            <DatePicker label="Day" labelStyle="inline" className="w-52" value={day} max={today} clearable={false} onChange={(next) => url.set({ date: next === today ? '' : next })} />
            <Button className="gap-1.5" loading={busy} onClick={download}>
              <Icon name="download" className="h-4 w-4" /> Download Excel
            </Button>
          </>
        }
      />
      <QueryView query={query} skeleton={<CardsSkeleton count={6} />}>
        {(data) => <DayReport data={data} isToday={day === today} />}
      </QueryView>
    </>
  );
}

function Figure({ label, value, hint, tone = 'text-fg', featured = false }) {
  return (
    <div className={cn('rounded-2xl border bg-surface p-4 shadow-sm', featured ? 'border-primary ring-1 ring-primary' : 'border-line')}>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={cn('mt-1 text-2xl font-bold tabular-nums', tone)}>{formatCurrency(value)}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function DayReport({ data, isToday }) {
  const { cash } = data;
  const received = Object.entries(data.received);
  const refunds = Object.entries(data.refunds);
  const riderColumns = [
    {
      key: 'rider',
      header: 'Rider',
      cell: (line) => (
        <span className="flex items-center gap-2">
          <Link href={`/riders/${line.riderId}`} className="font-semibold text-fg hover:text-primary hover:underline">{line.name}</Link>
          {line.isActive ? null : <Badge tone="neutral">Inactive</Badge>}
        </span>
      ),
    },
    { key: 'opening', header: 'Held at start', align: 'right', cell: (line) => formatCurrency(line.openingPaise) },
    { key: 'collected', header: 'Collected', align: 'right', cell: (line) => formatCurrency(line.collectedPaise) },
    { key: 'refunds', header: 'Refunds out', align: 'right', cell: (line) => formatCurrency(line.refundsPaidPaise) },
    { key: 'handed', header: 'Handed in', align: 'right', cell: (line) => formatCurrency(line.handedOverPaise) },
    { key: 'corrections', header: 'Corrections', align: 'right', cell: (line) => formatCurrency(line.correctionsPaise) },
    {
      key: 'closing',
      header: isToday ? 'Holding now' : 'Held at close',
      align: 'right',
      cell: (line) => <span className={cn('font-bold', line.closingPaise > 0 ? 'text-warning' : line.closingPaise < 0 ? 'text-danger' : 'text-fg')}>{formatCurrency(line.closingPaise)}</span>,
    },
  ];
  return (
    <div className="space-y-6">
      <section aria-labelledby="drawer-title" className="space-y-3">
        <h2 id="drawer-title" className="text-sm font-semibold uppercase tracking-wider text-muted">Cash for {formatDayKey(data.day)}</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Figure featured label="Into the shop's drawer" value={cash.intoShopPaise} hint="Counter cash + handed in by riders − cash refunds the shop paid" tone="text-primary" />
          <Figure label="Taken at the counter" value={cash.atCounterPaise} hint="Cash the shop took itself, after advance refunds" />
          <Figure label="Handed in by riders" value={cash.handedOverByRidersPaise} />
          <Figure label={isToday ? 'Still with riders now' : 'Still with riders at close'} value={cash.withRidersAtClosePaise} tone={cash.withRidersAtClosePaise > 0 ? 'text-warning' : 'text-fg'} />
          <Figure label="Collected by riders" value={cash.byRidersPaise} hint="At the door, this day" />
          <Figure label="Cash refunds paid by the shop" value={cash.refundsPaidByShopPaise} />
          <Figure label="Cash refunds handed out by riders" value={cash.refundsPaidByRidersPaise} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Money received, by method">
          {received.length === 0 ? (
            <p className="text-sm text-muted">Nothing received this day.</p>
          ) : (
            <dl className="space-y-2 text-sm">
              {received.map(([method, amount]) => (
                <div key={method} className="flex justify-between gap-3">
                  <dt className="text-muted">{PAYMENT_METHOD_LABEL[method] ?? method}</dt>
                  <dd className="font-semibold tabular-nums text-fg">{formatCurrency(amount)}</dd>
                </div>
              ))}
              <p className="pt-1 text-xs text-muted">After advance refunds and reversed mistakes.</p>
            </dl>
          )}
        </Card>
        <Card title="Refunds paid, by method">
          {refunds.length === 0 ? (
            <p className="text-sm text-muted">No refunds paid this day.</p>
          ) : (
            <dl className="space-y-2 text-sm">
              {refunds.map(([method, amount]) => (
                <div key={method} className="flex justify-between gap-3">
                  <dt className="text-muted">{PAYMENT_METHOD_LABEL[method] ?? method}</dt>
                  <dd className="font-semibold tabular-nums text-fg">{formatCurrency(amount)}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
      </div>

      <section aria-labelledby="riders-title" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="riders-title" className="text-sm font-semibold uppercase tracking-wider text-muted">Riders</h2>
          <Link href="/riders" className="text-sm font-semibold text-primary hover:underline">All riders</Link>
        </div>
        {data.riders.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">No rider held or moved any cash this day.</p>
        ) : (
          <DataTable caption="Rider cash" stickyHeader={false} columns={riderColumns} rows={data.riders} getKey={(line) => line.riderId} />
        )}
      </section>
    </div>
  );
}
