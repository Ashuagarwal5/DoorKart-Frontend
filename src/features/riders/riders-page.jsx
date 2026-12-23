'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState, QueryView, TableSkeleton } from '@/components/ui/states';
import { useAdmin } from '@/features/auth/auth-context';
import { HandoverDialog } from '@/features/riders/rider-cash-dialogs';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchRiders } from '@/services/api/riders-api';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/money';

/** Every rider at a glance: what they are carrying, what is still open, and the cash they hold. */
export function RidersPage() {
  const admin = useAdmin();
  const query = useApiQuery('riders', fetchRiders);
  const [handingOver, setHandingOver] = useState(null);
  const riders = query.data ?? [];
  const active = riders.filter((rider) => rider.isActive);
  const sum = (key) => riders.reduce((total, rider) => total + rider[key], 0);

  const columns = [
    {
      key: 'rider',
      header: 'Rider',
      cell: (rider) => (
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary sm:flex">
            <Icon name="rider" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <Link href={`/riders/${rider.id}`} className="font-semibold text-fg hover:text-primary hover:underline">{rider.name}</Link>
            <p className="truncate text-xs text-muted">{rider.email}</p>
          </div>
          {rider.isActive ? null : <Badge tone="neutral">Inactive</Badge>}
          {rider.openReports > 0 ? <Link href={`/riders/${rider.id}`}><Badge tone="warning">{rider.openReports === 1 ? '1 phone update to close' : `${rider.openReports} phone updates to close`}</Badge></Link> : null}
        </div>
      ),
    },
    {
      key: 'deliveries',
      header: 'Open deliveries',
      align: 'right',
      cell: (rider) => (rider.openDeliveries > 0 ? <Link href={`/orders?rider=${rider.id}`} className="font-semibold text-primary hover:underline">{rider.openDeliveries}</Link> : <span className="text-muted">0</span>),
    },
    { key: 'pickups', header: 'Open pickups', align: 'right', cell: (rider) => <span className={rider.openPickups > 0 ? 'font-semibold text-fg' : 'text-muted'}>{rider.openPickups}</span> },
    {
      key: 'cash',
      header: 'Cash in hand',
      align: 'right',
      cell: (rider) => (
        <span className={cn('font-bold tabular-nums', rider.cashInHandPaise > 0 ? 'text-warning' : rider.cashInHandPaise < 0 ? 'text-danger' : 'text-muted')}>
          {formatCurrency(rider.cashInHandPaise)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (rider) => (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {rider.cashInHandPaise > 0 ? (
            <Button variant="primary" className="gap-1.5" onClick={() => setHandingOver(rider)}>
              <Icon name="cash" className="h-4 w-4" /> Cash in
            </Button>
          ) : null}
          <Link href={`/riders/${rider.id}`} className={buttonClass({ className: 'gap-1.5' })}>
            <Icon name="eye" className="h-4 w-4" /> Details
          </Link>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Riders"
        description="Who is carrying what, and the cash each rider holds until they hand it in."
        actions={<Link href="/cash" className={buttonClass({ className: 'gap-1.5' })}><Icon name="wallet" className="h-4 w-4" /> Daily cash</Link>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Active riders" icon="rider" value={active.length} loading={query.status === 'loading'} />
        <StatCard label="Cash with riders" icon="cash" tone="warning" value={formatCurrency(sum('cashInHandPaise'))} loading={query.status === 'loading'} />
        <StatCard label="Open deliveries" icon="delivery" value={sum('openDeliveries')} loading={query.status === 'loading'} />
        <StatCard label="Open pickups" icon="returns" value={sum('openPickups')} loading={query.status === 'loading'} />
      </div>
      <QueryView
        query={query}
        skeleton={<TableSkeleton rows={3} columns={5} />}
        empty={(data) =>
          data.length === 0 ? (
            <EmptyState
              icon="rider"
              title="No riders yet"
              message={admin.role === 'SUPER_ADMIN' ? 'Add a staff account with the Rider role in Staff & Access.' : 'A super admin can add riders in Staff & Access.'}
              action={admin.role === 'SUPER_ADMIN' ? <Link href="/staff" className={buttonClass({ variant: 'primary' })}>Open Staff &amp; Access</Link> : undefined}
            />
          ) : null
        }>
        {(data) => <DataTable caption="Riders" columns={columns} rows={data} getKey={(rider) => rider.id} />}
      </QueryView>
      <HandoverDialog rider={handingOver} open={handingOver !== null} onClose={() => setHandingOver(null)} onDone={query.reload} />
    </>
  );
}
