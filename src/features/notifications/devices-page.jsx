'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { DEFAULT_PAGE_SIZE, Pagination } from '@/components/ui/pagination';
import { EmptyState, QueryView, TableSkeleton } from '@/components/ui/states';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchDevices, fetchNotificationOverview } from '@/services/api/notifications-api';
import { formatDateTime } from '@/utils/date';

import { errorLabel } from './labels';
import { NotificationsNav } from './notifications-nav';

const initials = (name) => (name ?? '?').trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || '?';

const COLUMNS = [
  {
    key: 'customer',
    header: 'Customer',
    cell: (d) => (
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary md:flex">
          {initials(d.account.fullName ?? d.account.email)}
        </span>
        <div className="min-w-0">
          <p className="break-words font-semibold text-fg">{d.account.fullName ?? '—'}</p>
          <p className="break-all text-xs font-normal text-muted">{d.account.email}</p>
        </div>
      </div>
    ),
  },
  {
    key: 'platform',
    header: 'Device',
    cell: (d) => (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Icon name="phone" className="h-4 w-4 text-muted" />
        {d.platform === 'ANDROID' ? 'Android' : 'iOS'}
        {d.appVersion ? <span className="text-xs text-muted">v{d.appVersion}</span> : null}
      </span>
    ),
  },
  { key: 'token', header: 'Registration', className: 'hidden lg:table-cell', cell: (d) => <span className="font-mono text-xs text-muted">…{d.tokenSuffix}</span> },
  { key: 'seen', header: 'Last registered', cell: (d) => <span className="whitespace-nowrap text-xs">{formatDateTime(d.lastRegisteredAt)}</span> },
  {
    key: 'status',
    header: 'Status',
    cell: (d) =>
      d.invalidatedAt ? (
        <div className="flex flex-col items-end gap-1 md:items-start">
          <Badge tone="danger">Inactive</Badge>
          <span className="text-xs text-muted">{errorLabel(d.invalidReason)}</span>
        </div>
      ) : (
        <Badge tone="success">Active</Badge>
      ),
  },
];

export function DevicesPage() {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const query = useApiQuery(`notification-devices:${page}:${limit}`, () => fetchDevices({ page, limit }));
  const overview = useApiQuery('notification-overview', fetchNotificationOverview);
  const total = query.status === 'success' ? query.data.pagination.total : null;
  const active = overview.status === 'success' ? overview.data.activeDevices : null;

  return (
    <>
      <PageHeader title="Devices" description="Phones that signed in and allowed notifications. Registration tokens are never shown in full." />
      <NotificationsNav />

      {total !== null && active !== null && total > 0 ? (
        <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-muted shadow-sm">
          <span>Registered <strong className="text-fg">{total}</strong></span>
          <span>Active <strong className="text-success">{active}</strong></span>
          <span>Inactive <strong className="text-fg">{Math.max(0, total - active)}</strong></span>
          <span className="flex items-center gap-1.5 text-xs">
            <Icon name="info" className="h-3.5 w-3.5" />
            A device goes inactive when Firebase says its registration expired or was removed.
          </span>
        </div>
      ) : null}

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(data) =>
          data.items.length === 0 ? (
            <EmptyState icon="phone" title="No devices registered" message="A device appears after a customer signs in on the Android app and allows notifications. Nothing to do here: until then customers still get messages in the app's inbox." />
          ) : null
        }>
        {(data) => (
          <DataTable
            caption="Registered devices"
            columns={COLUMNS}
            rows={data.items}
            getKey={(d) => d.id}
            rowClassName={(d) => (d.invalidatedAt ? 'bg-bg/60' : undefined)}
            footer={<Pagination className="" pagination={data.pagination} onPageChange={setPage} onLimitChange={(size) => { setLimit(size); setPage(1); }} />}
          />
        )}
      </QueryView>
    </>
  );
}
