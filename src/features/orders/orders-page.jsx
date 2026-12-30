'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination, toPageSize } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { DatePicker } from '@/components/ui/date-picker';
import { Dropdown } from '@/components/ui/dropdown';
import { Tooltip } from '@/components/ui/tooltip';
import { EmptyState, QueryView, TableSkeleton } from '@/components/ui/states';
import { OrderStatusBadge } from '@/components/ui/status-badge';
import { ORDER_STATUSES, ORDER_STATUS_LABEL, PAYMENT_STATUSES, PAYMENT_STATUS_LABEL } from '@/constants/status';
import { useApiQuery } from '@/hooks/use-api-query';
import { useUrlParams } from '@/hooks/use-url-params';
import { CollectCashAction, OrderActions } from '@/features/orders/order-actions';
import { currentEntry, statusLabel } from '@/features/orders/order-timeline';
import { fetchDashboard, fetchOrderLocations, fetchOrders } from '@/services/api/admin-api';
import { BulkRiderBar, OrderSelectBox, RIDER_ASSIGNABLE, RiderFilter } from '@/features/orders/order-rider-tools';
import { fetchRiders } from '@/services/api/riders-api';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';
import { isReplacement, OrderPaymentBadge, ReplacementBadge } from '@/features/returns/replacement-badge';
import { ReturnBadge } from '@/features/returns/return-badge';
import { formatCurrency } from '@/utils/money';

/** The two payment states an admin filters by. REFUNDED cannot happen yet. */
const PAYMENT_FILTERS = PAYMENT_STATUSES.filter((status) => status !== 'REFUNDED');
/** Cancelled orders split by who closed them. These have no tab of their own. */
const CLOSED_BY = { rejected: 'Rejected', customer: 'Cancelled by customer', shop: 'Cancelled by admin', expired: 'Cancelled automatically' };
/** Orders that have a return or refund case, by where the case stands. */
const RETURN_FILTERS = { any: 'Any return or refund', REQUESTED: 'Return needs review', APPROVED: 'Return in progress', COMPLETED: 'Return completed', REJECTED: 'Return rejected', WITHDRAWN: 'Return withdrawn by customer' };
const KIND_FILTERS = { STANDARD: 'Customer orders', REPLACEMENT: 'Replacements' };
const ADDRESS_FILTERS = [
  { key: 'area', label: 'Area', list: 'areas', any: 'Any area' },
  { key: 'city', label: 'City', list: 'cities', any: 'Any city' },
  { key: 'pincode', label: 'Pincode', list: 'pincodes', any: 'Any pincode' },
];
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const RIDER_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

const pad = (value) => String(value).padStart(2, '0');
/** A day as the YYYY-MM-DD text the orders filter uses, in this computer's time zone. */
const dayText = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const daysAgo = (count) => { const date = new Date(); date.setDate(date.getDate() - count); return dayText(date); };

const DATE_PRESETS = [
  { label: 'Today', range: () => ({ from: daysAgo(0), to: daysAgo(0) }) },
  { label: 'Yesterday', range: () => ({ from: daysAgo(1), to: daysAgo(1) }) },
  { label: 'Last 7 days', range: () => ({ from: daysAgo(6), to: daysAgo(0) }) },
  { label: 'This month', range: () => ({ from: dayText(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), to: daysAgo(0) }) },
];

/** "5 min ago", "3 h ago", "2 d ago": how long an order has been waiting. */
function timeAgo(iso) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  return `${Math.floor(minutes / 1440)} d ago`;
}
const OPEN_STATUSES = ['PLACED', 'CONFIRMED', 'PACKED', 'OUT_FOR_DELIVERY'];

const TILE_TONES = { primary: 'bg-primary-soft text-primary', warning: 'bg-warning-soft text-warning', success: 'bg-success-soft text-success', danger: 'bg-danger-soft text-danger' };

/** A headline figure that is also a shortcut to the matching list. */
function SummaryTile({ label, value, hint, icon, tone = 'primary', active, loading, onClick }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn('flex items-center gap-3 rounded-2xl border bg-surface p-3 text-left shadow-sm transition hover:shadow-md sm:p-4', active ? 'border-primary ring-1 ring-primary' : 'border-line')}>
      <span className={cn('hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl sm:flex', TILE_TONES[tone])}><Icon name={icon} /></span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium text-muted">{label}</span>
        <span className="block text-xl font-bold tabular-nums text-fg">{loading ? <span aria-label="Loading" className="mt-1 block h-6 w-14 animate-pulse rounded bg-line" /> : value}</span>
        {hint ? <span className="block truncate text-[11px] text-muted">{hint}</span> : null}
      </span>
    </button>
  );
}

const ICON_LINK = 'flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface hover:bg-primary-soft';

const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();

// `selection`: the tick boxes for giving several orders to a rider at once.
const columnsFor = (onChanged, selection) => [
  {
    key: 'order',
    header: 'Order',
    cell: (order) => (
      <div className="flex items-start gap-2.5">
        {selection ? <span className="pt-0.5"><OrderSelectBox order={order} checked={selection.ids.includes(order.id)} onToggle={selection.toggle} /></span> : null}
        <div>
          <Link href={`/orders/${order.id}`} className="whitespace-nowrap font-mono text-[13px] font-semibold text-primary hover:underline">
            {order.orderNumber}
          </Link>
          <p className="mt-0.5 whitespace-nowrap text-xs font-normal text-muted">{formatDateTime(order.createdAt)}</p>
          {order.replacementFor ? (
            <p className="mt-0.5 whitespace-nowrap text-[11px] text-muted">For <Link href={`/orders/${order.replacementFor.id}#returns`} className="font-semibold text-primary hover:underline">{order.replacementFor.orderNumber}</Link></p>
          ) : null}
          {OPEN_STATUSES.includes(order.orderStatus) ? (
            <p className={cn('mt-0.5 whitespace-nowrap text-[11px] font-semibold', order.orderStatus === 'PLACED' && Date.now() - new Date(order.createdAt).getTime() > 30 * 60000 ? 'text-danger' : 'text-muted')}>
              {order.orderStatus === 'PLACED' ? 'Waiting ' : isReplacement(order) ? 'Created ' : 'Placed '}{timeAgo(order.createdAt)}
            </p>
          ) : null}
          {order.rider ? (
            <p className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-[11px] text-muted">
              <Icon name="rider" className="h-3 w-3" /> {order.rider.name}
            </p>
          ) : null}
        </div>
      </div>
    ),
  },
  {
    key: 'customer',
    header: 'Customer',
    cell: (order) => (
      <div className="flex items-center justify-end gap-3 md:justify-start">
        <span aria-hidden="true" className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-primary-soft text-sm font-bold text-primary min-[1800px]:flex">
          {initials(order.customerName)}
        </span>
        <div className="min-w-0">
          <p className="break-words font-semibold text-fg md:max-w-44 md:truncate" title={order.customerName}>{order.customerName}</p>
          <p className="text-xs text-muted">{order.customerPhone}</p>
          {order.pincode ? <p className="hidden text-xs text-muted md:block min-[1800px]:hidden">{order.area} - {order.pincode}</p> : null}
        </div>
      </div>
    ),
  },
  {
    key: 'address',
    header: 'Address',
    className: 'hidden min-[1800px]:table-cell',
    cell: (order) =>
      order.pincode ? (
        <div className="max-w-56 md:truncate" title={`${order.addressLine1}, ${order.area}, ${order.city} - ${order.pincode}`}>
          <p className="truncate text-fg">{order.addressLine1}, {order.area}</p>
          <p className="text-xs text-muted">{order.city} - {order.pincode}</p>
        </div>
      ) : '—',
  },
  { key: 'items', header: 'Items', align: 'right', className: 'hidden 2xl:table-cell', cell: (order) => <span className="whitespace-nowrap">{order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}</span> },
  { key: 'total', header: 'Grand total', align: 'right', cell: (order) => <span className="whitespace-nowrap text-[15px] font-bold text-fg">{formatCurrency(order.grandTotalPaise)}</span> },
  { key: 'status', header: 'Status', className: '2xl:pl-6', cell: (order) => (<div><OrderStatusBadge status={order.orderStatus} label={statusLabel(order)} />{currentEntry(order) ? <p className="mt-1 whitespace-nowrap text-xs text-muted">{formatDateTime(currentEntry(order).createdAt)}</p> : null}{isReplacement(order) ? <div className="mt-1"><ReplacementBadge order={order} /></div> : null}{order.returns?.state ? <div className="mt-1"><ReturnBadge returns={order.returns} href={`/orders/${order.id}#returns`} /></div> : null}{order.locationCheck === 'PENDING' && order.orderStatus !== 'CANCELLED' ? <p className="mt-1 inline-flex rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-medium text-warning">Address check needed</p> : null}{order.goodsNeedChecking ? <p className="mt-1 inline-flex rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-medium text-warning">Goods need checking</p> : null}<div className="mt-1 hidden md:block 2xl:hidden"><OrderPaymentBadge order={order} /></div></div>) },
  { key: 'payment', header: 'Payment', className: 'hidden 2xl:table-cell', cell: (order) => <OrderPaymentBadge order={order} /> },
  {
    key: 'actions',
    header: 'Actions',
    align: 'right',
    cell: (order) => (
      <div className="flex flex-wrap items-center justify-end gap-1.5 md:!flex-nowrap">
        <OrderActions order={order} onChanged={onChanged} compact />
        <CollectCashAction order={order} onChanged={onChanged} compact />
        <Tooltip label="Call customer">
          <a href={`tel:${order.customerPhone}`} aria-label={`Call ${order.customerName}`} className={cn(ICON_LINK, '!p-0 !text-muted')}>
            <Icon name="call" className="h-4 w-4" />
          </a>
        </Tooltip>
        <Tooltip label="View order">
          <Link href={`/orders/${order.id}`} aria-label={`View order ${order.orderNumber}`} className={cn(ICON_LINK, '!p-0 !text-primary')}>
            <Icon name="eye" className="h-[18px] w-[18px]" />
          </Link>
        </Tooltip>
      </div>
    ),
  },
];

/** A value from the URL, kept only if it is one of the allowed ones. */
function oneOf(value, allowed) {
  return allowed.includes(value) ? value : undefined;
}

export function OrdersPage() {
  const url = useUrlParams();
  // Bumped by "Clear filters" to empty the search box; typing must never remount it.
  const [searchResetKey, setSearchResetKey] = useState(0);

  const filters = {
    page: url.page,
    limit: toPageSize(url.get('limit')),
    status: oneOf(url.get('status'), ORDER_STATUSES),
    paymentStatus: oneOf(url.get('paymentStatus'), PAYMENT_FILTERS),
    search: url.get('search') || undefined,
    closedBy: oneOf(url.get('closedBy'), Object.keys(CLOSED_BY)),
    returnStatus: oneOf(url.get('returnStatus'), Object.keys(RETURN_FILTERS)),
    goodsNeedChecking: oneOf(url.get('goodsNeedChecking'), ['true']),
    kind: oneOf(url.get('kind'), Object.keys(KIND_FILTERS)),
    area: url.get('area') || undefined,
    city: url.get('city') || undefined,
    pincode: url.get('pincode') || undefined,
    from: DAY_PATTERN.test(url.get('from')) ? url.get('from') : undefined,
    to: DAY_PATTERN.test(url.get('to')) ? url.get('to') : undefined,
    // A rider's id, or "none" for orders nobody has yet.
    riderId: RIDER_PATTERN.test(url.get('rider')) ? url.get('rider') : undefined,
  };
  const riders = useApiQuery('riders', fetchRiders);
  const riderList = riders.data ?? [];
  // All-time totals per status, for the numbers on the filter buttons.
  const counts = useApiQuery('order-counts', fetchDashboard);
  const byStatus = counts.data?.ordersByStatus;
  const countFor = (status) => {
    if (!byStatus) return null;
    return status ? byStatus[status] ?? 0 : Object.values(byStatus).reduce((sum, value) => sum + value, 0);
  };
  const locations = useApiQuery('order-locations', fetchOrderLocations);
  const queryKey = `orders:${JSON.stringify(filters)}`;
  const query = useApiQuery(queryKey, () => fetchOrders(filters));
  const hasFilters = Boolean(filters.returnStatus || filters.kind || filters.goodsNeedChecking || filters.closedBy || filters.area || filters.city || filters.pincode || filters.status || filters.paymentStatus || filters.search || filters.from || filters.to || filters.riderId);
  // Ticked orders belong to the list they were ticked in: another filter or page starts with none.
  const [picked, setPicked] = useState({ key: '', ids: [] });
  const pickedIds = picked.key === queryKey ? picked.ids : [];
  const selection = {
    ids: pickedIds,
    toggle: (id) => setPicked({ key: queryKey, ids: pickedIds.includes(id) ? pickedIds.filter((other) => other !== id) : [...pickedIds, id] }),
  };
  const riderName = filters.riderId === 'none' ? 'No rider yet' : riderList.find((rider) => rider.id === filters.riderId)?.name ?? 'Selected rider';

  const activeChips = [
    filters.search && { label: `Search: ${filters.search}`, clear: () => { setSearchResetKey((key) => key + 1); url.set({ search: '' }); } },
    (filters.status || filters.closedBy) && { label: filters.closedBy ? CLOSED_BY[filters.closedBy] : ORDER_STATUS_LABEL[filters.status], clear: () => url.set({ status: '', closedBy: '' }) },
    filters.returnStatus && { label: `Returns: ${RETURN_FILTERS[filters.returnStatus]}`, clear: () => url.set({ returnStatus: '' }) },
    filters.kind && { label: KIND_FILTERS[filters.kind], clear: () => url.set({ kind: '' }) },
    filters.goodsNeedChecking && { label: 'Goods need checking', clear: () => url.set({ goodsNeedChecking: '' }) },
    filters.paymentStatus && { label: `Payment: ${PAYMENT_STATUS_LABEL[filters.paymentStatus]}`, clear: () => url.set({ paymentStatus: '' }) },
    (filters.from || filters.to) && { label: filters.from === filters.to ? `Placed ${filters.from}` : `Placed ${filters.from ?? '…'} to ${filters.to ?? '…'}`, clear: () => url.set({ from: '', to: '' }) },
    filters.area && { label: `Area: ${filters.area}`, clear: () => url.set({ area: '' }) },
    filters.city && { label: `City: ${filters.city}`, clear: () => url.set({ city: '' }) },
    filters.pincode && { label: `Pincode: ${filters.pincode}`, clear: () => url.set({ pincode: '' }) },
    filters.riderId && { label: `Rider: ${riderName}`, clear: () => url.set({ rider: '' }) },
  ].filter(Boolean);

  return (
    <>
      {/* <PageHeader title="Orders" description="Every order placed in the app." /> */}

      <div className="mb-2 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryTile label="Placed today" icon="orders" value={counts.data?.todayOrders} hint={counts.data ? `${formatCurrency(counts.data.todayRevenuePaise)} delivered today` : undefined} loading={counts.status === 'loading'} active={filters.from === daysAgo(0) && filters.to === daysAgo(0) && !filters.status} onClick={() => url.set({ from: daysAgo(0), to: daysAgo(0), status: '', closedBy: '', paymentStatus: '' })} />
        <SummaryTile label="Waiting for you" icon="bell" tone="warning" value={byStatus ? byStatus.PLACED ?? 0 : undefined} hint="New orders to confirm" loading={counts.status === 'loading'} active={filters.status === 'PLACED'} onClick={() => url.set({ status: 'PLACED', closedBy: '', from: '', to: '' })} />
        <SummaryTile label="Out for delivery" icon="delivery" value={counts.data?.outForDeliveryOrders} hint="On the way to customers" loading={counts.status === 'loading'} active={filters.status === 'OUT_FOR_DELIVERY'} onClick={() => url.set({ status: 'OUT_FOR_DELIVERY', closedBy: '', from: '', to: '' })} />
        <SummaryTile label="Cash to collect" icon="rupee" tone="danger" value={counts.data ? formatCurrency(counts.data.cashPendingPaise) : undefined} hint={counts.data ? `${counts.data.deliveredUnpaidOrders} delivered, unpaid` : undefined} loading={counts.status === 'loading'} active={filters.status === 'DELIVERED' && filters.paymentStatus === 'PENDING'} onClick={() => url.set({ status: 'DELIVERED', paymentStatus: 'PENDING', closedBy: '', from: '', to: '' })} />
      </div>

{/* Stays under the top bar while the list scrolls. One line high, so the table header can sit right below it. */}
      <div role="group" aria-label="Filter by order status" style={{ scrollbarWidth: 'none' }} className="sticky top-16 z-20 -mx-4 mb-2 flex h-14 items-center gap-1.5 overflow-x-auto bg-bg px-4 sm:-mx-5 sm:px-5">
        {[undefined, ...ORDER_STATUSES].map((status) => {
          const isSelected = filters.closedBy ? status === 'CANCELLED' : filters.status === status;
          return (
            <button
              key={status ?? 'all'}
              type="button"
              aria-pressed={isSelected}
              onClick={() => url.set({ status: status ?? '', closedBy: '' })}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors',
                isSelected
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-line bg-surface text-muted hover:border-primary hover:text-fg'
              )}>
              {status ? ORDER_STATUS_LABEL[status] : 'All orders'}
              {countFor(status) === null ? null : (
                <span className={cn('min-w-6 rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none tabular-nums', isSelected ? 'bg-surface text-primary' : 'bg-tint text-muted')}>
                  {countFor(status)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mb-3 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full min-w-56 flex-1 sm:w-auto">
            <span aria-hidden="true" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted">Search</span>
            <SearchInput
              key={searchResetKey}
              label="Search orders"
              placeholder="Order number, name or phone"
              defaultValue={filters.search ?? ''}
              onSearch={(search) => url.set({ search }, { replace: true })}
              className="w-full"
            />
          </div>
          <Dropdown label="Status" className="w-full sm:w-48" value={filters.closedBy ?? filters.status ?? ''} onChange={(value) => url.set(value in CLOSED_BY ? { status: '', closedBy: value } : { status: value, closedBy: '' })}
            options={[{ value: '', label: 'All statuses' }, ...ORDER_STATUSES.map((status) => ({ value: status, label: ORDER_STATUS_LABEL[status] })), ...Object.entries(CLOSED_BY).map(([value, label]) => ({ value, label }))]} />
          <Dropdown label="Payment" className="w-full sm:w-40" value={filters.paymentStatus ?? ''} onChange={(value) => url.set({ paymentStatus: value })}
            options={[{ value: '', label: 'Any payment' }, ...PAYMENT_FILTERS.map((status) => ({ value: status, label: PAYMENT_STATUS_LABEL[status] }))]} />
          <RiderFilter value={filters.riderId} riders={riderList} onChange={(value) => url.set({ rider: value })} />
          <Dropdown label="Returns & refunds" className="w-full sm:w-52" value={filters.returnStatus ?? ''} onChange={(value) => url.set({ returnStatus: value })}
            options={[{ value: '', label: 'No filter' }, ...Object.entries(RETURN_FILTERS).map(([value, label]) => ({ value, label }))]} />
          <Dropdown label="Type" className="w-full sm:w-44" value={filters.kind ?? ''} onChange={(value) => url.set({ kind: value })}
            options={[{ value: '', label: 'All orders' }, ...Object.entries(KIND_FILTERS).map(([value, label]) => ({ value, label }))]} />
          {ADDRESS_FILTERS.map(({ key, label, list, any }) => {
            const found = locations.data?.[list] ?? [];
            // A value from a saved link stays visible even if no order has it any more.
            const values = filters[key] && !found.includes(filters[key]) ? [filters[key], ...found] : found;
            return (
              <Dropdown key={key} label={label} className="w-full sm:w-44" value={filters[key] ?? ''} onChange={(value) => url.set({ [key]: value })}
                options={[{ value: '', label: any }, ...values.map((value) => ({ value, label: value }))]} />
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-2 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">Placed</span>
            {DATE_PRESETS.map((preset) => {
              const range = preset.range();
              const selected = filters.from === range.from && filters.to === range.to;
              return (
                <button key={preset.label} type="button" aria-pressed={selected} onClick={() => url.set(selected ? { from: '', to: '' } : range)} className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors', selected ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-fg hover:border-primary hover:text-primary')}>
                  {preset.label}
                </button>
              );
            })}
          </div>
          <DatePicker label="From" labelStyle="filter" className="w-44" value={filters.from ?? ''} max={filters.to} onChange={(from) => url.set({ from })} />
          <DatePicker label="To" labelStyle="filter" className="w-44" value={filters.to ?? ''} min={filters.from} onChange={(to) => url.set({ to })} />
        </div>

        {activeChips.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span className="text-xs text-muted">Showing:</span>
            {activeChips.map((chip) => (
              <button key={chip.label} type="button" onClick={chip.clear} aria-label={`Remove filter ${chip.label}`} className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/15">
                {chip.label}
                <Icon name="close" className="h-3 w-3" />
              </button>
            ))}
            <Button
              variant="ghost"
              onClick={() => {
                setSearchResetKey((key) => key + 1);
                url.set({ status: '', closedBy: '', returnStatus: '', kind: '', goodsNeedChecking: '', paymentStatus: '', search: '', area: '', city: '', pincode: '', from: '', to: '', rider: '' });
              }}>
              Clear all
            </Button>
          </div>
        ) : null}
      </div>

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon={hasFilters ? 'search' : 'orders'}
              title={hasFilters ? 'No orders match these filters' : 'No orders yet'}
              message={hasFilters ? 'Try a different search or clear the filters.' : 'Orders placed in the app will appear here.'}
            />
          ) : null
        }>
        {(data) => (
          <>
            {pickedIds.length > 0 ? (
              <BulkRiderBar
                selected={data.items.filter((order) => pickedIds.includes(order.id))}
                selectableCount={data.items.filter((order) => RIDER_ASSIGNABLE.includes(order.orderStatus)).length}
                riders={riderList}
                onSelectAll={() => setPicked({ key: queryKey, ids: data.items.filter((order) => RIDER_ASSIGNABLE.includes(order.orderStatus)).map((order) => order.id) })}
                onClear={() => setPicked({ key: queryKey, ids: [] })}
                onDone={() => { setPicked({ key: queryKey, ids: [] }); query.reload(); riders.reload(); }}
              />
            ) : null}
            <DataTable
              caption="Orders"
              stickyHeader="below-bar"
              columns={columnsFor(() => { query.reload(); counts.reload(); }, selection)}
              rows={data.items}
              getKey={(order) => order.id}
              footer={<Pagination className="" pagination={data.pagination} onPageChange={(page) => url.set({ page })} onLimitChange={(limit) => url.set({ limit })} />}
            />
          </>
        )}
      </QueryView>
    </>
  );
}
