'use client';

import { OrderReturnsPanel } from '@/features/returns/order-returns';
import { isReplacement, isSwapPending, OrderPaymentBadge, ReplacementBadge } from '@/features/returns/replacement-badge';
import { FAULT_REASON_LABEL } from '@/features/returns/replacement-model';
import { ReturnBadge } from '@/features/returns/return-badge';

import Link from 'next/link';
import { useParams } from 'next/navigation';

import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { ProductThumb } from '@/components/products/product-thumb';
import { PageHeader } from '@/components/ui/page-header';
import { QueryView, DetailSkeleton } from '@/components/ui/states';
import { OrderStatusBadge } from '@/components/ui/status-badge';
import { CollectCashAction, OrderActions } from '@/features/orders/order-actions';
import { OrderPaymentsCard } from '@/features/orders/order-payments-card';
import { addressText } from '@/features/orders/customer-contact';
import { CustomerFlagNotice, OrderCustomerCard } from '@/features/orders/order-customer-card';
import { OrderBill } from '@/features/orders/order-bill';
import { OrderProgress } from '@/features/orders/order-progress';
import { OrderRiderCard } from '@/features/orders/order-rider-card';
import { OrderLocationCheck } from '@/features/orders/order-location-check';
import { OrderGoodsCheck, OrderHandoverCard } from '@/features/orders/order-handover';
import { OrderTimeline } from '@/features/orders/order-timeline-card';
import { currentEntry, statusLabel } from '@/features/orders/order-timeline';
import { useToast } from '@/components/ui/toast';
import { copyText } from '@/utils/clipboard';
import { useNow } from '@/hooks/use-now';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchOrder } from '@/services/api/admin-api';
import { formatDateTime } from '@/utils/date';
import { formatCurrency } from '@/utils/money';
import { cn } from '@/utils/cn';

/** The terms an order line was bought with, as short chips. Lines from before they were kept show none. */
function lineTermChips(item) {
  const chips = [];
  if (item.isReturnable === false) chips.push('Not returnable');
  else if (item.returnWindowDays != null) chips.push(`${item.returnWindowDays}-day return`);
  if (item.deliveryChargeMode === 'FREE') chips.push('Free delivery');
  if (item.deliveryChargeMode === 'CUSTOM' && item.deliveryChargePaise != null) chips.push(`Delivery ${formatCurrency(item.deliveryChargePaise)}`);
  if (item.isReplaceable) chips.push(`${item.replacementWindowDays}-day replacement`);
  if (item.openBoxPromised) chips.push('Open-box');
  return chips;
}

const ITEM_COLUMNS = [
  {
    key: 'product',
    header: 'Product',
    cell: (item) => (
      <div className="flex items-center gap-3">
        <ProductThumb url={item.productImage} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-line" />
        <div className="min-w-0">
          <p className="font-semibold text-fg">{item.productName}{item.packLabel ? ` - ${item.packLabel}` : ''}<span className="block text-xs font-normal text-muted">{item.components?.map(c => `${c.productName} × ${c.unitsPerPack}`).join(', ')}</span></p>
          <p className="mt-1 flex flex-wrap gap-1">
            <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-[11px] font-normal text-muted">{item.sku}</span>
            {lineTermChips(item).map((chip) => <span key={chip} className="rounded bg-bg px-1.5 py-0.5 text-[11px] text-muted">{chip}</span>)}
          </p>
        </div>
      </div>
    ),
  },
  { key: 'price', header: 'Unit price', align: 'right', cell: (item) => formatCurrency(item.unitPricePaise) },
  { key: 'qty', header: 'Qty', align: 'right', cell: (item) => item.quantity },
  { key: 'total', header: 'Line total', align: 'right', cell: (item) => <span className="font-bold text-fg">{formatCurrency(item.lineTotalPaise)}</span> },
];

export function OrderDetailPage() {
  const { id } = useParams();
  const query = useApiQuery(`order:${id}`, () => fetchOrder(id));

  return (
    <QueryView
      query={query}
      skeleton={
        <>
          <PageHeader title="Order" backHref="/orders" backLabel="All orders" />
          <DetailSkeleton />
        </>
      }>
      {(order) => <OrderDetailContent order={order} reload={query.reload} />}
    </QueryView>
  );
}

/** "2 h 10 min", "45 min", "3 d 4 h": a length of time in the shop's words. */
function spanText(milliseconds) {
  const minutes = Math.max(0, Math.round(milliseconds / 60000));
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return `${Math.floor(minutes / 1440)} d ${Math.floor((minutes % 1440) / 60)} h`;
}

/** The colour that tells the shop how urgent the order is. */
const STEP_TONE = {
  PLACED: 'border-l-info',
  CONFIRMED: 'border-l-primary',
  PACKED: 'border-l-primary',
  OUT_FOR_DELIVERY: 'border-l-warning',
  DELIVERY_FAILED: 'border-l-danger',
  DELIVERED: 'border-l-success',
  CANCELLED: 'border-l-danger',
};

function Fact({ icon, label, children, hint, tone }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-sm">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary"><Icon name={icon} className="h-5 w-5" /></span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className={cn('truncate text-base font-bold tabular-nums text-fg', tone)}>{children}</p>
        {hint ? <p className="truncate text-xs text-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

/** The four things the shop looks for first: how much, how to pay, where to, and how long it has taken. */
function OrderFacts({ order }) {
  const now = useNow(true, 60000);
  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const delivered = (order.statusHistory ?? []).findLast((entry) => entry.status === 'DELIVERED');
  const isOpen = ['PLACED', 'CONFIRMED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERY_FAILED'].includes(order.orderStatus);
  const address = order.deliveryAddress;
  const owed = order.amountDuePaise ?? order.grandTotalPaise;
  const paid = order.amountPaidPaise ?? 0;
  const due = order.paymentStatus === 'PENDING' && order.orderStatus !== 'CANCELLED';
  const paymentHint = order.paymentCollectedAt ? `Paid ${formatDateTime(order.paymentCollectedAt)}` : paid > 0 ? `${formatCurrency(paid)} paid so far` : undefined;
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Fact icon="rupee" label="Order total" hint={`${order.items.length} ${order.items.length === 1 ? 'product' : 'products'} · ${units} ${units === 1 ? 'unit' : 'units'}`}>{formatCurrency(order.grandTotalPaise)}</Fact>
      <Fact icon="returns" label="Payment" tone={due ? 'text-warning' : 'text-success'} hint={paymentHint}>{isReplacement(order) ? 'Nothing to pay' : order.paymentStatus === 'COLLECTED' ? 'Paid in full' : order.orderStatus === 'CANCELLED' ? 'Not needed' : `${formatCurrency(owed)} due`}</Fact>
      <Fact icon="location" label="Deliver to" hint={`${address.city} - ${address.pincode}`}>{address.area}</Fact>
      <Fact icon="bell" label={delivered ? 'Delivered in' : isOpen ? 'Open for' : 'Placed'} hint={formatDateTime(order.createdAt)}>
        {delivered ? spanText(new Date(delivered.createdAt) - new Date(order.createdAt)) : isOpen ? spanText(now - new Date(order.createdAt).getTime()) : formatDateTime(order.createdAt)}
      </Fact>
    </div>
  );
}

/** One line per item, to paste into a message or tick off while packing. */
function packingList(order) {
  return [
    `Order ${order.orderNumber}`,
    ...order.items.map((item) => `${item.quantity} x ${item.productName}${item.packLabel ? ` - ${item.packLabel}` : ''} (${item.sku})`),
  ].join('\n');
}

function CopyButton({ text, done, icon, label }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await copyText(text);
      toast.success(done);
    } catch {
      toast.error('Could not copy. Select the text and copy it by hand.');
    }
  };
  return (
    <button type="button" onClick={copy} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-fg hover:bg-bg print:hidden">
      <Icon name={icon} className="h-4 w-4" /> {label}
    </button>
  );
}

function CopyNumber({ orderNumber }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await copyText(orderNumber);
      toast.success(`Order number ${orderNumber} copied.`);
    } catch {
      toast.error('Could not copy. Select the number and copy it by hand.');
    }
  };
  return (
    <button type="button" onClick={copy} aria-label={`Copy order number ${orderNumber}`} title="Copy order number" className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:border-primary hover:text-primary">
      <Icon name="link" className="h-4 w-4" />
    </button>
  );
}

function TotalRow({ label, children }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}

function OrderTotals({ order }) {
  return (
    <dl className="ml-auto w-full space-y-1.5 rounded-2xl border border-line bg-surface p-4 text-sm shadow-sm md:max-w-xs md:border-0 md:p-0 md:shadow-none">
      <TotalRow label="Subtotal">{formatCurrency(order.subtotalPaise)}</TotalRow>
      <TotalRow label="Delivery charge">{order.deliveryChargePaise === 0 ? 'Free' : formatCurrency(order.deliveryChargePaise)}</TotalRow>
      <TotalRow label={order.couponCode ? `Coupon ${order.couponCode}` : 'Discount'}>{order.discountPaise === 0 ? '—' : `-${formatCurrency(order.discountPaise)}`}</TotalRow>
      <div className="flex justify-between gap-4 border-t border-line pt-2 text-base font-bold text-fg">
        <dt>Grand total</dt>
        <dd className="tabular-nums">{formatCurrency(order.grandTotalPaise)}</dd>
      </div>
    </dl>
  );
}

/** The same for a replacement: it is decided on the order first bought, so this only packs and delivers it. */
function replacementStep(order) {
  const { blockedBy } = order.replacement;
  switch (order.orderStatus) {
    case 'CANCELLED':
      return { icon: 'close', title: 'Replacement cancelled', hint: 'It was not sent. The original order says what was decided instead.' };
    case 'DELIVERED':
      return { icon: 'check', title: 'Replacement delivered', hint: 'There was nothing to pay. Recorded by mistake? A super admin can undo it on the original order.' };
    case 'OUT_FOR_DELIVERY':
      if (isSwapPending(order)) return { icon: 'refresh', title: 'On its way, to be swapped', hint: 'At the door: collect the faulty item, then hand over the good one. Nothing to pay.' };
      return { icon: 'delivery', title: 'Replacement on its way', hint: 'Nothing to collect. Record the delivery when it is done.' };
    default:
      if (order.handover.goodsNeedChecking) return { icon: 'products', title: 'Check the refused goods first', hint: 'The customer refused them at the door. Check them below, then send it again or wait for new stock.' };
      if (blockedBy) return { icon: 'clock', title: 'Not ready to go out yet', hint: blockedBy };
      return null;
  }
}

/** What the order is waiting for, in the shop's words. */
function nextStep(order) {
  const own = isReplacement(order) ? replacementStep(order) : null;
  if (own) return own;
  switch (order.orderStatus) {
    case 'PLACED':
      return { icon: 'bell', title: 'New order: approve or reject it', hint: 'Check the items and address, and call the customer if anything is unclear.' };
    case 'CONFIRMED':
      return { icon: 'products', title: 'Pack this order', hint: 'Collect the items below, then mark it as packed.' };
    case 'PACKED':
      return { icon: 'delivery', title: 'Ready to leave the shop', hint: 'Print the bill and send it out for delivery.' };
    case 'OUT_FOR_DELIVERY':
      return (order.amountDuePaise ?? order.grandTotalPaise) > 0
        ? { icon: 'delivery', title: 'Out for delivery', hint: `Collect ${formatCurrency(order.amountDuePaise ?? order.grandTotalPaise)} in cash, then record the delivery and the payment.` }
        : { icon: 'delivery', title: 'Out for delivery', hint: 'Already paid in full: nothing to collect. Record the delivery when it is done.' };
    case 'DELIVERY_FAILED':
      if (order.handover.goodsNeedChecking) return { icon: 'products', title: 'Check the returned goods first', hint: 'The customer refused them at the door. Check them below, then keep or cancel the order.' };
      return { icon: 'alert', title: 'Delivery failed', hint: isReplacement(order) ? 'Send it out again, or decide something else on the original order.' : 'Send it out again, or cancel the order.' };
    case 'DELIVERED':
      return order.paymentStatus === 'PENDING'
        ? { icon: 'returns', title: 'Delivered, cash not yet recorded', hint: `${formatCurrency(order.amountDuePaise ?? order.grandTotalPaise)} is still to be marked as collected.` }
        : { icon: 'check', title: 'Order complete', hint: 'Delivered, with nothing left to collect.' };
    default: {
      const label = statusLabel(order);
      const entry = currentEntry(order);
      const when = entry ? ` on ${formatDateTime(entry.createdAt)}` : '';
      const who = entry?.changedBy ? ` by ${entry.changedBy.name}` : '';
      return {
        icon: 'close',
        title: `Order ${label.charAt(0).toLowerCase()}${label.slice(1)}`,
        hint: `${label === 'Rejected' ? 'Rejected' : 'Cancelled'}${when}${who}. Its stock went back on sale.${entry?.note ? ` Reason: ${entry.note}` : ''}`,
      };
    }
  }
}

function NextStep({ order, reload }) {
  const step = nextStep(order);
  return (
    <section aria-labelledby="next-heading" className={cn('overflow-hidden rounded-2xl border border-l-4 border-line bg-surface shadow-sm', STEP_TONE[order.orderStatus])}>
      {order.orderStatus === 'CANCELLED' ? null : (
        <div className="border-b border-line px-4 py-5 sm:px-6">
          <OrderProgress status={order.orderStatus} history={order.statusHistory} />
        </div>
      )}
      <div className="flex flex-col gap-4 bg-tint px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-primary shadow-sm">
            <Icon name={step.icon} className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h2 id="next-heading" className="text-base font-bold leading-snug text-fg">{step.title}</h2>
            <p className="mt-0.5 text-sm leading-snug text-muted">{step.hint}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 md:justify-end [&_button]:min-h-10">
          {order.orderStatus === 'CANCELLED' ? null : <OrderActions order={order} onChanged={reload} quiet />}
          <CollectCashAction order={order} onChanged={reload} />
        </div>
      </div>
    </section>
  );
}

/** On a replacement: why it exists, and where everything about it is decided. */
function ReplacementCard({ order }) {
  const { originalOrder, faultReason, collect } = order.replacement;
  return (
    <Card title="Replacement">
      <p className="text-sm text-fg">
        This order brings a good item for a faulty one ({(FAULT_REASON_LABEL[faultReason] ?? faultReason).toLowerCase()}). Pickups, stock, a refund instead, and later returns are all handled on the original order.
      </p>
      {isSwapPending(order) ? (
        <div className="mt-3 rounded-lg bg-primary-soft px-3 py-2 text-sm text-fg">
          <p className="font-semibold">Collect the faulty item at the door</p>
          <ul>
            {collect.map((item) => <li key={`${item.productName}-${item.packLabel ?? ''}`}>{item.quantity} × {item.productName}{item.packLabel ? ` · ${item.packLabel}` : ''}</li>)}
          </ul>
        </div>
      ) : null}
      <Link href={`/orders/${originalOrder.id}#returns`} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
        Open {originalOrder.orderNumber} <Icon name="arrowRight" className="h-3.5 w-3.5" />
      </Link>
    </Card>
  );
}

function OrderDetailContent({ order, reload }) {
  const address = order.deliveryAddress;

  return (
    <>
      <OrderBill order={order} />
      <div className="space-y-6 print:hidden">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <Link href="/orders" aria-label="All orders" title="All orders" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:border-primary hover:text-primary">
              <Icon name="arrowLeft" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="break-all text-2xl font-bold tracking-tight text-fg">{order.orderNumber}</h1>
                <CopyNumber orderNumber={order.orderNumber} />
                <OrderStatusBadge status={order.orderStatus} label={statusLabel(order)} />
                <OrderPaymentBadge order={order} />
                <ReplacementBadge order={order} />
                <ReturnBadge returns={order.returns} href="#returns" />
              </div>
              <p className="mt-1 text-sm text-muted">
                {isReplacement(order) ? (
                  <>
                    Created {formatDateTime(order.createdAt)} to replace an item of{' '}
                    <Link href={`/orders/${order.replacement.originalOrder.id}#returns`} className="font-semibold text-primary hover:underline">{order.replacement.originalOrder.orderNumber}</Link>
                  </>
                ) : `Placed ${formatDateTime(order.createdAt)}`}
              </p>
            </div>
          </div>
          <Button onClick={() => window.print()} className="gap-2">
            <Icon name="print" className="h-4 w-4" />
            Print bill
          </Button>
        </header>

        <CustomerFlagNotice order={order} />

        <NextStep order={order} reload={reload} />

        <OrderFacts order={order} />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <section aria-labelledby="items-heading">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 id="items-heading" className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Items ({order.items.length}) · {order.items.reduce((sum, item) => sum + item.quantity, 0)} units to pack
                </h2>
                <CopyButton text={packingList(order)} done="Packing list copied." icon="orders" label="Copy packing list" />
              </div>
              <DataTable caption="Order items" columns={ITEM_COLUMNS} rows={order.items} getKey={(item) => item.id} footer={<OrderTotals order={order} />} />
            </section>

            <OrderTimeline order={order} />
            <div id="returns" className="scroll-mt-24">
              {isReplacement(order) ? <ReplacementCard order={order} /> : <OrderReturnsPanel orderId={order.id} orderUpdatedAt={order.updatedAt} />}
            </div>
          </div>

          <div className="min-w-0 space-y-6">
            <OrderLocationCheck order={order} onChanged={reload} />
            <OrderGoodsCheck order={order} onChanged={reload} />
            <OrderHandoverCard order={order} onChanged={reload} />

            {isReplacement(order) ? null : <OrderPaymentsCard order={order} onChanged={reload} />}

            <OrderRiderCard key={`${order.rider?.id ?? 'none'}:${order.riderHistory?.length ?? 0}`} order={order} onChanged={reload} />

            <OrderCustomerCard order={order} />

            <Card title="Delivery address">
              <div className="flex gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <Icon name="location" />
                </span>
                <address className="min-w-0 space-y-0.5 break-words text-sm not-italic text-fg">
                  <p>{address.addressLine1}</p>
                  {address.addressLine2 ? <p>{address.addressLine2}</p> : null}
                  {address.landmark ? <p className="text-muted">Landmark: {address.landmark}</p> : null}
                  <p>
                    {address.area}, {address.city} - {address.pincode}
                  </p>
                  {address.state ? <p>{address.state}</p> : null}
                  {address.deliveryInstructions ? (
                    <p className="mt-1 rounded-md bg-warning-soft px-2 py-1 text-xs text-fg">Delivery note: {address.deliveryInstructions}</p>
                  ) : null}
                  {order.pinPincodeMismatch ? (
                    <p className="mt-1 rounded-md bg-danger-soft px-2 py-1 text-xs text-danger">Pin and pincode differ: the customer&apos;s map pin is in another pincode. Check the address before delivery.</p>
                  ) : null}
                  {order.locationCheck?.status === 'CHECKED' ? (
                    <p className="mt-1 text-xs text-muted">Address checked by phone by {order.locationCheck.checkedByName} on {formatDateTime(order.locationCheck.checkedAt)}</p>
                  ) : null}
                </address>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 print:hidden">
              <CopyButton text={addressText(order)} done="Address copied." icon="link" label="Copy address" />
              <a
                href={
                  address.latitude != null && address.longitude != null
                    ? `https://www.google.com/maps/search/?api=1&query=${address.latitude},${address.longitude}`
                    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address.addressLine1}, ${address.area}, ${address.city} ${address.pincode}`)}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-fg hover:bg-bg">
                <Icon name="location" className="h-4 w-4" /> {address.latitude != null ? 'Open pin in Maps' : 'Open in Maps'}
              </a>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
