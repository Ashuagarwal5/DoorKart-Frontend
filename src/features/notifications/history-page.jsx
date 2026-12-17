'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

import { Button, buttonClass } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { DatePicker } from '@/components/ui/date-picker';
import { Dropdown } from '@/components/ui/dropdown';
import { Icon } from '@/components/ui/icons';
import { Modal } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination, toPageSize } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState, QueryView, TableSkeleton, TextSkeleton } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { useApiQuery } from '@/hooks/use-api-query';
import { useUrlParams } from '@/hooks/use-url-params';
import { getErrorMessage } from '@/services/api/api-error';
import {
  fetchNotificationDetail,
  fetchNotificationEvents,
  fetchNotificationHistory,
  fetchNotificationOverview,
  retryNotification,
} from '@/services/api/notifications-api';
import { cn } from '@/utils/cn';
import { formatDate, formatDateTime } from '@/utils/date';

import { FilterChips } from './filter-chips';
import { errorLabel, NotificationStatusBadge, shopDay, STATUS_HINT, STATUS_LABEL, STATUSES } from './labels';
import { NotificationsNav } from './notifications-nav';

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const day = (value) => (DAY_PATTERN.test(value) ? value : undefined);
const dayText = (value) => formatDate(`${value}T12:00:00+05:30`);
const oneOf = (value, allowed) => (allowed.includes(value) ? value : undefined);
const ACTION = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-primary transition-colors hover:bg-primary-soft';

export function HistoryPage() {
  const url = useUrlParams();
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [clearingSearch, setClearingSearch] = useState(false);
  const [openId, setOpenId] = useState(null);

  const filters = {
    page: url.page,
    limit: toPageSize(url.get('limit')),
    search: url.get('search') || undefined,
    status: oneOf(url.get('status'), STATUSES),
    eventKey: url.get('eventKey') || undefined,
    from: day(url.get('from')),
    to: day(url.get('to')),
  };
  if (clearingSearch && !filters.search) {
    setClearingSearch(false);
    setSearchResetKey((key) => key + 1);
  }
  const query = useApiQuery(`notification-history:${JSON.stringify(filters)}`, () => fetchNotificationHistory(filters));
  const events = useApiQuery('notification-events', fetchNotificationEvents);
  const overview = useApiQuery('notification-overview', fetchNotificationOverview);
  const week = overview.status === 'success' ? overview.data.last7Days : null;
  const eventName = (key) => events.data?.find((event) => event.key === key)?.name ?? key;

  // The cards count the last seven days, so pressing one shows exactly those notifications.
  const lastWeek = shopDay(6);
  const isWeekCard = (status) => filters.status === status && filters.from === lastWeek && !filters.to;
  const showWeek = (status) => url.set({ status, from: lastWeek, to: '' });

  const chips = [
    filters.search && { label: `Search: ${filters.search}`, clear: () => { setClearingSearch(true); url.set({ search: '' }); } },
    filters.status && { label: STATUS_LABEL[filters.status], clear: () => url.set({ status: '' }) },
    filters.eventKey && { label: `Event: ${eventName(filters.eventKey)}`, clear: () => url.set({ eventKey: '' }) },
    (filters.from || filters.to) && {
      label: `Created ${filters.from ? dayText(filters.from) : 'any'} – ${filters.to ? dayText(filters.to) : 'any'}`,
      clear: () => url.set({ from: '', to: '' }),
    },
  ].filter(Boolean);
  const clearAll = () => {
    setClearingSearch(true);
    url.set({ search: '', status: '', eventKey: '', from: '', to: '' });
  };

  const columns = [
    {
      key: 'title',
      header: 'Notification',
      cell: (n) => (
        <div className="min-w-0 text-left">
          <button type="button" className="max-w-xs break-words text-left font-semibold text-fg hover:text-primary hover:underline" onClick={() => setOpenId(n.id)}>{n.title}</button>
          <span className="flex flex-wrap items-center gap-1.5 text-xs font-normal text-muted">
            {eventName(n.eventKey)}
            {n.isTest ? <Badge tone="info">Test</Badge> : null}
          </span>
        </div>
      ),
    },
    {
      key: 'recipient',
      header: 'Recipient',
      cell: (n) => (
        <div className="min-w-0">
          <p className="break-words text-fg">{n.account.fullName ?? '—'}</p>
          <p className="break-all text-xs text-muted">{n.account.email}</p>
        </div>
      ),
    },
    { key: 'reference', header: 'Order', className: 'hidden lg:table-cell', cell: (n) => (n.reference ? <span className="font-mono text-[13px]">{n.reference}</span> : <span className="text-muted">—</span>) },
    {
      key: 'status',
      header: 'Status',
      cell: (n) => (
        <div className="flex flex-col items-end gap-1 md:items-start">
          <NotificationStatusBadge status={n.status} />
          {n.errorCategory ? <span className="text-xs text-muted">{errorLabel(n.errorCategory)}</span> : null}
        </div>
      ),
    },
    { key: 'attempts', header: 'Tries', align: 'right', className: 'hidden xl:table-cell', cell: (n) => n.attemptCount },
    {
      key: 'created',
      header: 'Created',
      cell: (n) => (
        <div className="whitespace-nowrap text-xs">
          <p className="text-fg">{formatDateTime(n.createdAt)}</p>
          {n.processedAt ? <p className="text-muted">Processed {formatDateTime(n.processedAt)}</p> : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (n) => (
        <div className="flex justify-end">
          <Tooltip label="Details">
            <button type="button" aria-label={`Details of ${n.title}`} onClick={() => setOpenId(n.id)} className={ACTION}>
              <Icon name="eye" className="h-[18px] w-[18px]" />
            </button>
          </Tooltip>
        </div>
      ),
    },
  ];

  const statCard = (status, label, icon, tone) => (
    <StatCard label={label} icon={icon} tone={tone} value={week?.[status]} loading={!week} active={isWeekCard(status)} onClick={() => showWeek(status)} />
  );

  return (
    <>
      <PageHeader title="Notification history" description="Every notification sent to a customer, with each delivery attempt." />
      <NotificationsNav />

      <div className="mb-2 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCard('SENT', 'Sent · 7 days', 'send', 'success')}
        {statCard('FAILED', 'Failed · 7 days', 'alert', 'warning')}
        {statCard('SKIPPED', 'Skipped · 7 days', 'eyeOff', 'neutral')}
        {statCard('PENDING', 'Pending · 7 days', 'clock', 'primary')}
      </div>
      <p className="mb-4 flex items-start gap-2 text-xs text-muted">
        <Icon name="info" className="mt-0.5 h-3.5 w-3.5" />
        {STATUS_HINT}
      </p>

      <div className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <div className="sm:col-span-2">
            <span aria-hidden="true" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted">Search</span>
            <SearchInput key={searchResetKey} label="Search notifications" placeholder="Order, title or customer email" defaultValue={filters.search ?? ''}
              onSearch={(search) => url.set({ search }, { replace: true })} className="!max-w-none" />
          </div>
          <Dropdown label="Status" value={filters.status ?? ''} onChange={(status) => url.set({ status })}
            options={[{ value: '', label: 'All statuses' }, ...STATUSES.map((value) => ({ value, label: STATUS_LABEL[value] }))]} />
          <Dropdown label="Event" value={filters.eventKey ?? ''} onChange={(eventKey) => url.set({ eventKey })}
            options={[{ value: '', label: 'All events' }, ...(events.data ?? []).map((event) => ({ value: event.key, label: event.name }))]} />
          <DatePicker label="From" labelStyle="filter" value={filters.from ?? ''} max={filters.to} onChange={(from) => url.set({ from })} />
          <DatePicker label="To" labelStyle="filter" value={filters.to ?? ''} min={filters.from} onChange={(to) => url.set({ to })} />
        </div>
        <FilterChips chips={chips} onClearAll={clearAll} />
      </div>

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon="history"
              title={chips.length > 0 ? 'No notifications match' : 'No notifications yet'}
              message={chips.length > 0 ? 'Try a different search, status or date.' : 'Each notification sent to a customer appears here, with every delivery attempt. Nothing is sent until an event has an enabled template.'}
              action={chips.length > 0 ? <Button onClick={clearAll}>Clear filters</Button> : <Link href="/notifications" className={buttonClass()}>Check the setup steps</Link>}
            />
          ) : null
        }>
        {(data) => (
          <DataTable
            caption="Notification history"
            columns={columns}
            rows={data.items}
            getKey={(n) => n.id}
            rowClassName={(n) => (n.status === 'FAILED' ? 'bg-danger-soft/30' : undefined)}
            footer={<Pagination className="" pagination={data.pagination} onPageChange={(page) => url.set({ page })} onLimitChange={(limit) => url.set({ limit })} />}
          />
        )}
      </QueryView>
      <DetailModal id={openId} onClose={() => setOpenId(null)} onChanged={() => { query.reload(); overview.reload(); }} />
    </>
  );
}

function DetailModal({ id, onClose, onChanged }) {
  return (
    <Modal open={id !== null} onClose={onClose} title="Notification details" wide>
      {id ? <DetailBody key={id} id={id} onChanged={onChanged} /> : null}
    </Modal>
  );
}

function Fact({ label, children, className }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="break-words text-sm text-fg">{children}</dd>
    </div>
  );
}

function MessageBox({ label, title, body }) {
  return (
    <div className="rounded-xl border border-line bg-bg p-3">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">{label}</p>
      <p className="font-semibold text-fg">{title}</p>
      <p className="whitespace-pre-wrap break-words text-sm text-fg">{body}</p>
    </div>
  );
}

function DetailBody({ id, onChanged }) {
  const toast = useToast();
  const query = useApiQuery(`notification-detail:${id}`, () => fetchNotificationDetail(id));
  const [busy, setBusy] = useState(false);

  async function retry() {
    setBusy(true);
    try {
      await retryNotification(id);
      toast.success('Queued for another attempt.');
      query.reload();
      onChanged();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <QueryView query={query} skeleton={<TextSkeleton lines={8} />}>
      {(n) => (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <NotificationStatusBadge status={n.status} />
              {n.errorCategory ? <span className="text-xs text-danger">{errorLabel(n.errorCategory)}</span> : null}
            </div>
            {n.status === 'FAILED' || n.status === 'SKIPPED' ? (
              <Button size="sm" variant="primary" loading={busy} onClick={retry}>
                <Icon name="refresh" className="h-3.5 w-3.5" /> Retry
              </Button>
            ) : null}
          </div>
          <dl className="grid gap-x-4 gap-y-3 rounded-xl border border-line p-3 sm:grid-cols-3">
            <Fact label="Recipient" className="sm:col-span-2">{n.account.fullName ?? '—'} · {n.account.email}</Fact>
            <Fact label="Order">{n.reference ?? '—'}</Fact>
            <Fact label="Event"><span className="font-mono text-xs">{n.eventKey}</span></Fact>
            <Fact label="Template">{n.templateName ?? 'Deleted template'}</Fact>
            <Fact label="Opens">{n.targetScreen}</Fact>
            <Fact label="Created">{formatDateTime(n.createdAt)}</Fact>
            <Fact label="Sent to FCM">{n.sentAt ? formatDateTime(n.sentAt) : '—'}</Fact>
            <Fact label="Attempts">{n.attemptCount}</Fact>
            <Fact label="FCM message ID" className="sm:col-span-3"><span className="break-all font-mono text-xs">{n.fcmMessageId ?? '—'}</span></Fact>
          </dl>
          <div className="grid gap-3 sm:grid-cols-2">
            <MessageBox label="Push text" title={n.pushTitle} body={n.pushBody} />
            <MessageBox label={`Inbox text · ${n.readAt ? `read ${formatDateTime(n.readAt)}` : 'unread'}`} title={n.title} body={n.body} />
          </div>
          <div>
            <p className="mb-1.5 font-semibold text-fg">Delivery attempts</p>
            {n.deliveries.length === 0 ? (
              <p className="text-muted">No device was contacted.</p>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line">
                {n.deliveries.map((delivery) => (
                  <li key={delivery.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="text-fg">Attempt {delivery.attempt} · device …{delivery.tokenSuffix}</span>
                    <span className="flex items-center gap-2 text-xs">
                      {delivery.status === 'SENT' ? <Badge tone="success">Accepted by FCM</Badge> : <Badge tone="danger">{errorLabel(delivery.errorCategory)}</Badge>}
                      <span className="text-muted">{formatDateTime(delivery.createdAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </QueryView>
  );
}
