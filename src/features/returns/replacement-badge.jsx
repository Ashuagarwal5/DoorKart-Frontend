import { Badge } from '@/components/ui/badge';
import { PaymentStatusBadge } from '@/components/ui/status-badge';

export const isReplacement = (order) => order.kind === 'REPLACEMENT';

/** Its faulty item is still with the customer, to be collected in the same visit. The list and the order page say it in their own way. */
export const isSwapPending = (order) => Boolean(order.replacement?.swapPending ?? order.swapPending) && !['DELIVERED', 'CANCELLED'].includes(order.orderStatus);

/** Marks an order that replaces a faulty item, and one that waits for stock. Nothing for an order a customer placed. */
export function ReplacementBadge({ order }) {
  if (!isReplacement(order)) return null;
  const waiting = order.awaitingStock && order.orderStatus !== 'CANCELLED';
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone="primary">Replacement</Badge>
      {isSwapPending(order) ? <Badge tone="info">Swap</Badge> : null}
      {waiting ? <Badge tone="warning">Waiting for stock</Badge> : null}
    </span>
  );
}

/** A replacement costs nothing, so "Collected" would only confuse. */
export function OrderPaymentBadge({ order }) {
  return isReplacement(order) ? <Badge>Nothing to pay</Badge> : <PaymentStatusBadge status={order.paymentStatus} />;
}
