'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Dropdown } from '@/components/ui/dropdown';
import { TextArea } from '@/components/ui/field';
import { Modal, ModalActions } from '@/components/ui/modal';
import { Pagination } from '@/components/ui/pagination';
import { Icon } from '@/components/ui/icons';
import { EmptyState, QueryView, DetailSkeleton } from '@/components/ui/states';
import { OrderStatusBadge } from '@/components/ui/status-badge';
import { OrderPaymentBadge, ReplacementBadge } from '@/features/returns/replacement-badge';
import { ReturnBadge } from '@/features/returns/return-badge';
import { RETURN_KIND_LABEL, RETURN_STATUS_LABEL, RETURN_STATUS_TONE } from '@/features/returns/return-labels';
import { useToast } from '@/components/ui/toast';
import { useApiQuery } from '@/hooks/use-api-query';
import { useNow } from '@/hooks/use-now';
import { CANCELLED_BY_LABEL, ORDER_STATUS_LABEL, ORDER_STATUSES, PAYMENT_STATUS_LABEL, PAYMENT_STATUSES } from '@/constants/status';
import { fetchCustomer, fetchCustomerOrders, updateCustomerFlag } from '@/services/api/admin-api';
import { getErrorMessage } from '@/services/api/api-error';
import { landmarkText } from '@/utils/address';
import { cn } from '@/utils/cn';
import { copyText } from '@/utils/clipboard';
import { customerInitials, customerTags, FLAG_LABEL, timeAgo, whatsAppLink } from '@/utils/customer';
import { formatDate, formatDateTime } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

const ORDER_COLUMNS = [
  {
    key: 'order',
    header: 'Order',
    cell: (order) => (
      <Link href={`/orders/${order.id}`} className="font-semibold text-primary hover:underline">
        {order.orderNumber}
      </Link>
    ),
  },
  { key: 'placed', header: 'Placed', cell: (order) => <span className="whitespace-nowrap">{formatDateTime(order.createdAt)}</span> },
  { key: 'items', header: 'Items', align: 'right', className: 'hidden md:table-cell', cell: (order) => order.itemCount },
  { key: 'total', header: 'Total', align: 'right', cell: (order) => <span className="whitespace-nowrap font-bold text-fg">{formatCurrency(order.grandTotalPaise)}</span> },
  {
    key: 'status',
    header: 'Status',
    className: 'md:pl-6',
    cell: (order) => (
      <div className="space-y-1">
        <OrderStatusBadge status={order.orderStatus} label={order.cancelledBy ? CANCELLED_BY_LABEL[order.cancelledBy] : undefined} />
        <ReplacementBadge order={order} />
        <ReturnBadge returns={order.returns} href={`/orders/${order.id}#returns`} />
      </div>
    ),
  },
  { key: 'payment', header: 'Payment', cell: (order) => <OrderPaymentBadge order={order} /> },
];

const ACTION = 'inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm font-medium hover:bg-primary-soft';

function Tile({ label, value, hint, tone }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">{label}</p>
      <p className={cn('mt-1 text-2xl font-bold tabular-nums', tone === 'warning' ? 'text-warning' : 'text-fg')}>{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function AddressCard({ address }) {
  const lines = [address.addressLine1, address.addressLine2, landmarkText(address.landmark), `${address.area}, ${address.city} ${address.pincode}`].filter(Boolean);
  const mapQuery = encodeURIComponent(`${address.addressLine1}, ${address.area}, ${address.city} ${address.pincode}`);
  return (
    <li className="rounded-xl border border-line p-3">
      <p className="text-sm leading-relaxed text-fg">{lines.join(', ')}</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>Used {address.orderCount} {address.orderCount === 1 ? 'time' : 'times'} · last {formatDate(address.lastUsedAt)}</span>
        <a href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
          <Icon name="location" className="h-3.5 w-3.5" /> Maps
        </a>
      </div>
    </li>
  );
}

const FLAG_CHOICES = [
  { value: 'NONE', title: 'Normal', hint: 'No restrictions.' },
  { value: 'RISKY_COD', title: 'Risky for cash on delivery', hint: 'Only a warning for you and your riders. They can still order.' },
  { value: 'BLOCKED', title: 'Blocked', hint: 'Cannot place new orders. Orders already placed carry on.' },
];

function FlagDialog({ customer, open, onClose, onSaved }) {
  const toast = useToast();
  const [flag, setFlag] = useState(customer.flag);
  const [note, setNote] = useState(customer.flagNote ?? '');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    if (flag !== 'NONE' && note.trim() === '') {
      setError('Add a short reason so the next person knows why.');
      return;
    }
    setSaving(true);
    try {
      await updateCustomerFlag(customer.id, { flag, note: flag === 'NONE' ? null : note.trim() });
      toast.success(flag === 'NONE' ? 'Flag removed.' : flag === 'BLOCKED' ? 'Customer blocked.' : 'Marked as risky for cash on delivery.');
      onSaved();
      onClose();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} wide title={`Flag ${customer.name}`} description="Only you and your team see this. The customer never does.">
      <form onSubmit={save} noValidate className="space-y-4">
        <div role="radiogroup" aria-label="Flag" className="space-y-2">
          {FLAG_CHOICES.map((choice) => (
            <label key={choice.value} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3', flag === choice.value ? 'border-primary bg-primary-soft/40' : 'border-line hover:bg-bg')}>
              <input type="radio" name="flag" value={choice.value} checked={flag === choice.value} onChange={() => { setFlag(choice.value); setError(null); }} className="mt-1 h-4 w-4 accent-primary" />
              <span>
                <span className={cn('block text-sm font-semibold', choice.value === 'BLOCKED' ? 'text-danger' : 'text-fg')}>{choice.title}</span>
                <span className="block text-xs text-muted">{choice.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {flag !== 'NONE' ? (
          <TextArea label="Reason" required rows={3} maxLength={500} value={note} onChange={(event) => { setNote(event.target.value); setError(null); }} error={error ?? undefined} hint="For example: refused two deliveries, or abusive to the rider." disabled={saving} />
        ) : error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <ModalActions>
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant={flag === 'BLOCKED' ? 'danger' : 'primary'} loading={saving}>Save</Button>
        </ModalActions>
      </form>
    </Modal>
  );
}

function FlagBanner({ customer, onEdit, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (customer.flag === 'NONE') return null;
  const blocked = customer.flag === 'BLOCKED';
  const clearFlag = async () => {
    setBusy(true);
    try {
      await updateCustomerFlag(customer.id, { flag: 'NONE' });
      toast.success(blocked ? `${customer.name} can order again.` : 'Flag removed.');
      onChanged();
    } catch (failure) {
      toast.error(getErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div role="status" className={cn('mb-6 flex flex-wrap items-center gap-3 rounded-2xl border p-4', blocked ? 'border-danger/30 bg-danger-soft' : 'border-warning/30 bg-warning-soft')}>
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface', blocked ? 'text-danger' : 'text-warning')}><Icon name="alert" /></span>
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm font-bold', blocked ? 'text-danger' : 'text-warning')}>{blocked ? 'Blocked: cannot place new orders' : 'Risky for cash on delivery'}</p>
        <p className="break-words text-sm text-fg">{customer.flagNote}</p>
        {customer.flaggedAt ? <p className="text-xs text-muted">Since {formatDate(customer.flaggedAt)}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={clearFlag} loading={busy}>{blocked ? 'Unblock customer' : 'Remove flag'}</Button>
        <Button onClick={onEdit} disabled={busy}>Change</Button>
      </div>
    </div>
  );
}

/** Return and refund cases for this customer's orders. Hidden when there are none. */
function ReturnsCard({ customer }) {
  if (customer.returns.length === 0) return null;
  return (
    <Card title={`Returns & refunds (${customer.returns.length})`}>
      <p className="mb-3 text-xs text-muted">
        {customer.openReturnCount > 0 ? `${customer.openReturnCount} still need the shop. ` : ''}
        Refunded so far {formatCurrency(customer.refundedPaise)}.
      </p>
      <ul className="divide-y divide-line">
        {customer.returns.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 first:pt-0 last:pb-0">
            <Link href={`/orders/${row.orderId}#returns`} className="font-semibold text-primary hover:underline">{row.orderNumber}</Link>
            <Badge tone={RETURN_STATUS_TONE[row.status]}>{RETURN_STATUS_LABEL[row.status]}</Badge>
            <span className="text-xs text-muted">{RETURN_KIND_LABEL[row.kind]} · {formatDate(row.createdAt)}</span>
            <span className="min-w-0 flex-1 truncate text-sm text-muted" title={row.reason}>{row.reason}</span>
            <span className="whitespace-nowrap font-bold text-fg">{row.kind === 'REPLACEMENT' ? 'No refund' : formatCurrency(row.approvedAmountPaise ?? row.requestedAmountPaise)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const PAGE_SIZES = [5, 10, 25];
/** Dropdown values that mean "cancelled by ...", mapped to the server's `closedBy`. */
const CANCELLED_BY_FILTER = { by_customer: 'customer', by_admin: 'shop', rejected: 'rejected', expired: 'expired' };
const CANCELLED_BY_OPTIONS = [
  { value: 'by_customer', label: CANCELLED_BY_LABEL.CUSTOMER },
  { value: 'by_admin', label: CANCELLED_BY_LABEL.SHOP },
  { value: 'rejected', label: CANCELLED_BY_LABEL.REJECTED },
  { value: 'expired', label: CANCELLED_BY_LABEL.EXPIRED },
];

/** Every order this customer has placed, a page at a time. */
function OrderHistory({ customer }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [status, setStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const closedBy = status in CANCELLED_BY_FILTER ? CANCELLED_BY_FILTER[status] : undefined;
  const filters = { page, limit, status: closedBy ? undefined : status || undefined, closedBy, paymentStatus: paymentStatus || undefined };
  const query = useApiQuery(`customer-orders:${customer.id}:${JSON.stringify(filters)}`, () => fetchCustomerOrders(customer.id, filters));
  const filtered = Boolean(status || paymentStatus);

  const statusOptions = [{ value: '', label: 'Any status' }, ...ORDER_STATUSES.map((value) => ({ value, label: ORDER_STATUS_LABEL[value] })), ...CANCELLED_BY_OPTIONS];
  const paymentOptions = [{ value: '', label: 'Any payment' }, ...PAYMENT_STATUSES.map((value) => ({ value, label: PAYMENT_STATUS_LABEL[value] }))];

  return (
    <section aria-label="Orders">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-fg">Order history</h2>
          <p className="text-xs text-muted">{customer.orderCount} {customer.orderCount === 1 ? 'order' : 'orders'} in total. Free replacements are listed too, but not counted.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Dropdown label="Status" className="w-44" value={status} options={statusOptions} onChange={(value) => { setStatus(value); setPage(1); }} />
          <Dropdown label="Payment" className="w-40" value={paymentStatus} options={paymentOptions} onChange={(value) => { setPaymentStatus(value); setPage(1); }} />
          {filtered ? <Button variant="ghost" onClick={() => { setStatus(''); setPaymentStatus(''); setPage(1); }}>Clear</Button> : null}
        </div>
      </div>
      <QueryView
        query={query}
        empty={(data) => (data.items.length === 0 ? <EmptyState icon="orders" title={filtered ? 'No orders match' : 'No orders yet'} message={filtered ? 'Try a different status or payment filter.' : 'Orders appear here once this customer buys something.'} /> : null)}>
        {(data) => (
          <DataTable
            caption="Orders"
            columns={ORDER_COLUMNS}
            rows={data.items}
            getKey={(order) => order.id}
            footer={<Pagination className="" pagination={{ ...data.pagination, limit }} onPageChange={setPage} onLimitChange={(size) => { setLimit(PAGE_SIZES.includes(size) ? size : 10); setPage(1); }} />}
          />
        )}
      </QueryView>
    </section>
  );
}

function CustomerProfile({ customer, onChanged }) {
  const toast = useToast();
  const now = useNow(true, 60_000);
  const [flagging, setFlagging] = useState(false);
  const whatsApp = whatsAppLink(customer.mobile);
  const copyNumber = async () => {
    try {
      await copyText(customer.mobile);
      toast.success('Number copied.');
    } catch {
      toast.error('Could not copy. Select the number and copy it by hand.');
    }
  };

  return (
    <>
      <header className="mb-6">
        <Link href="/customers" className="mb-2 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"><Icon name="arrowLeft" className="h-4 w-4" /> All customers</Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-soft text-lg font-bold text-primary">
              {customerInitials(customer.name)}
            </span>
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-bold tracking-tight text-fg">{customer.name}</h1>
              <p className="mt-0.5 text-sm text-muted">{customer.mobile} · customer since {formatDate(customer.createdAt)}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {customerTags(customer, now).map((tag) => <Badge key={tag.label} tone={tag.tone}>{tag.label}</Badge>)}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a href={`tel:${customer.mobile}`} className={ACTION}><Icon name="call" className="h-4 w-4" /> Call</a>
            {whatsApp ? <a href={whatsApp} target="_blank" rel="noreferrer" className={ACTION}><Icon name="whatsapp" className="h-4 w-4 text-success" /> WhatsApp</a> : null}
            <button type="button" onClick={copyNumber} className={ACTION}><Icon name="link" className="h-4 w-4" /> Copy number</button>
            <button type="button" onClick={() => setFlagging(true)} className={cn(ACTION, customer.flag === 'BLOCKED' ? 'text-danger' : customer.flag === 'RISKY_COD' ? 'text-warning' : '')}><Icon name="alert" className="h-4 w-4" /> {customer.flag === 'NONE' ? 'Flag customer' : FLAG_LABEL[customer.flag]}</button>
          </div>
        </div>
      </header>

      <FlagBanner customer={customer} onEdit={() => setFlagging(true)} onChanged={onChanged} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Total purchases" value={formatCurrency(customer.totalOrderValuePaise)} hint={customer.averageOrderPaise > 0 ? `${formatCurrency(customer.averageOrderPaise)} per order` : 'Cancelled and failed orders not counted'} />
        <Tile label="Orders" value={customer.orderCount} hint={customer.cancelledCount > 0 ? `${customer.cancelledCount} cancelled${customer.cancelledByCustomerCount > 0 ? ` (${customer.cancelledByCustomerCount} by them)` : ''}` : customer.openOrderCount > 0 ? `${customer.openOrderCount} in progress` : 'None cancelled'} />
        <Tile label="Cash owed" value={formatCurrency(customer.cashPendingPaise)} tone={customer.cashPendingPaise > 0 ? 'warning' : undefined} hint={customer.cashPendingPaise > 0 ? 'Delivered, not yet collected' : 'Nothing to collect'} />
        <Tile label="Last order" value={timeAgo(customer.lastOrderAt, now) ?? 'Never'} hint={customer.firstOrderAt ? `First order ${formatDate(customer.firstOrderAt)}` : 'Has not ordered yet'} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-1">
          <Card title="Delivery addresses">
            <>
              {customer.addresses.length === 0 ? (
                <p className="text-sm text-muted">No addresses yet. They appear after the first order.</p>
              ) : (
                <ul className="space-y-3">{customer.addresses.map((address, index) => <AddressCard key={index} address={address} />)}</ul>
              )}
            </>
          </Card>

          <Card title="Favourite products">
            <>
              {customer.topProducts.length === 0 ? (
                <p className="text-sm text-muted">Nothing bought yet.</p>
              ) : (
                <ol className="space-y-2.5">
                  {customer.topProducts.map((product, index) => (
                    <li key={product.productId} className="flex items-center gap-3 text-sm">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-bg text-xs font-bold text-muted">{index + 1}</span>
                      <span className="min-w-0 flex-1 break-words text-fg">{product.name}</span>
                      <span className="shrink-0 text-xs text-muted">{product.quantity} bought</span>
                    </li>
                  ))}
                </ol>
              )}
            </>
          </Card>
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-2">
          <ReturnsCard customer={customer} />
          <OrderHistory customer={customer} />
        </div>
      </div>

      {flagging ? <FlagDialog customer={customer} open onClose={() => setFlagging(false)} onSaved={onChanged} /> : null}
    </>
  );
}

export function CustomerDetailPage() {
  const { id } = useParams();
  const query = useApiQuery(`customer:${id}`, () => fetchCustomer(id));

  return (
    <QueryView
      query={query}
      skeleton={
        <>
          <div className="mb-6 h-8 w-48 animate-pulse rounded-md bg-line" />
          <DetailSkeleton />
        </>
      }>
      {(customer) => <CustomerProfile customer={customer} onChanged={query.reload} />}
    </QueryView>
  );
}
