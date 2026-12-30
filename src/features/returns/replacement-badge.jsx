import { Badge } from '@/components/ui/badge';
import { PaymentStatusBadge } from '@/components/ui/status-badge';

export const isReplacement = (order) => order.kind === 'REPLACEMENT';

/** Marks an order that replaces a faulty item, and one that waits for stock. Nothing for an order a customer placed. */
export function ReplacementBadge({ order }) {
  if (!isReplacement(order)) return null;
  const waiting = order.awaitingStock && order.orderStatus !== 'CANCELLED';
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone="primary">Replacement</Badge>
      {waiting ? <Badge tone="warning">Waiting for stock</Badge> : null}
    </span>
  );
}

/** A replacement costs nothing, so "Collected" would only confuse. */
export function OrderPaymentBadge({ order }) {
  return isReplacement(order) ? <Badge>Nothing to pay</Badge> : <PaymentStatusBadge status={order.paymentStatus} />;
}
