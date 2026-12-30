'use client';

import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { CheckboxField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { OrderStatusBadge } from '@/components/ui/status-badge';
import { useAdmin } from '@/features/auth/auth-context';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

import { atTheShop, FAULT_REASON_LABEL } from './replacement-model';

/** What is wrong, the order that brings the good item, its stock, and how the customer can have a refund instead. */
export function ReplacementFacts({ row }) {
  const { replacement } = row;
  const { order } = replacement;
  const open = row.status === 'REQUESTED' || row.status === 'APPROVED';
  const running = open && row.kind === 'REPLACEMENT';
  const stock = !running || !order || order.orderStatus === 'CANCELLED'
    ? null
    : order.stockReady
      ? { tone: 'success', text: 'Stock has arrived' }
      : order.awaitingStock
        ? { tone: 'warning', text: 'Waiting for stock' }
        : ['CONFIRMED', 'PACKED'].includes(order.orderStatus) ? { tone: 'info', text: 'Stock kept aside' } : null;
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm">
      <p className="text-fg">
        <span className="text-muted">What is wrong:</span> <span className="font-semibold">{FAULT_REASON_LABEL[replacement.faultReason] ?? replacement.faultReason}</span>
        {replacement.number > 1 ? <span className="text-muted"> · replacement number {replacement.number} for this item</span> : null}
      </p>
      {order ? (
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-muted">Replacement order</span>
          <Link href={`/orders/${order.id}`} className="font-mono text-[13px] font-semibold text-primary hover:underline">{order.orderNumber}</Link>
          <OrderStatusBadge status={order.orderStatus} />
          {stock ? <Badge tone={stock.tone}>{stock.text}</Badge> : null}
          {order.goodsNeedChecking ? <Badge tone="warning">Goods need checking</Badge> : null}
        </p>
      ) : null}
      {replacement.convertedAt ? (
        <p className="text-fg">Changed to a refund on {formatDateTime(replacement.convertedAt)}: the customer agreed {replacement.refundAgreedBy === 'PHONE' ? `by phone with ${replacement.refundAgreedByName}` : 'in the app'}.</p>
      ) : replacement.refundOfferedAt ? (
        <p className="text-fg">A refund of {formatCurrency(replacement.refundOfferPaise)} was offered on {formatDateTime(replacement.refundOfferedAt)} by {replacement.refundOfferedByName}.{running ? ' No answer recorded yet.' : ''}</p>
      ) : null}
      {running ? (
        <p className="flex items-start gap-1.5 text-xs text-muted">
          <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {order?.goodsNeedChecking
            ? 'The customer refused this replacement at the door. Check the goods on the replacement order first; then you can offer a refund here.'
            : atTheShop(row)
            ? 'Does the customer want their money back instead? Choose “Customer wants a refund” below. For a faulty item they may always ask for it.'
            : 'The replacement has left the shop. If the customer wants their money back instead, record a return and refund once it is delivered or comes back.'}
        </p>
      ) : null}
    </div>
  );
}

/** What approving does, step by step, and the owner's limit. */
export function ApproveReplacementFields({ row }) {
  const admin = useAdmin();
  const { number, maxReplacements } = row.replacement;
  const tooMany = number > maxReplacements;
  return (
    <>
      <ol className="list-decimal space-y-1 rounded-lg bg-surface px-3 py-2 pl-8 text-sm text-fg ring-1 ring-line">
        <li>A new order for ₹0 is made for the same address, and one good item is kept aside. With none in stock, it waits.</li>
        <li>You collect the faulty item and check it at the shop.</li>
        <li>Then you pack and deliver the replacement like any other order. There is nothing to pay.</li>
      </ol>
      {tooMany ? (
        <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          This item was already replaced {number - 1} times. {admin?.role === 'SUPER_ADMIN' ? 'Think about a refund instead. You can still approve it, and it is written in the security activity.' : 'Only a super admin can approve another one. You can give a refund instead.'}
        </p>
      ) : null}
    </>
  );
}

/** What the customer would get back, worked out by the server, and their agreement when they take it now. */
export function RefundInsteadFields({ action, quote, confirmed, setConfirmed }) {
  if (quote.status === 'loading') return <p className="text-sm text-muted">Working out the refund…</p>;
  if (quote.status === 'error') return <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{quote.error.message}</p>;
  if (!quote.data) return null;
  const { refundPaise, deliveryPaise } = quote.data;
  return (
    <>
      <p className={cn('rounded-lg bg-surface px-3 py-2 text-sm text-fg ring-1 ring-line')}>
        The customer gets <strong>{formatCurrency(refundPaise)}</strong> back{deliveryPaise > 0 ? `, including ${formatCurrency(deliveryPaise)} for delivery` : ''}. This is what they paid for the item.
      </p>
      {action === 'CONVERT_TO_REFUND' ? (
        <>
          <p className="text-xs text-muted">The replacement is cancelled, and anything kept aside for it goes back on sale. The faulty item is still collected and checked; after that you pay the refund.</p>
          <CheckboxField label={`I spoke to the customer, and they agree to a refund of ${formatCurrency(refundPaise)} instead of a replacement.`} checked={confirmed} required onChange={(event) => setConfirmed(event.target.checked)} />
        </>
      ) : (
        <p className="text-xs text-muted">The customer is told the amount. Nothing changes until they agree: then choose “Customer wants a refund”.</p>
      )}
    </>
  );
}
