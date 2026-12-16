import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icons';
import { ORDER_STATUS_LABEL } from '@/constants/status';
import { buildTimeline } from '@/features/orders/order-timeline';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';

const ICONS = {
  PLACED: 'bell',
  CONFIRMED: 'check',
  PACKED: 'products',
  OUT_FOR_DELIVERY: 'delivery',
  DELIVERED: 'check',
  CANCELLED: 'close',
  DELIVERY_FAILED: 'alert',
};

const tone = ({ kind, status }) => {
  if (kind === 'payment') return status === 'COLLECTED' ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning';
  if (status === 'CANCELLED' || status === 'DELIVERY_FAILED') return 'bg-danger-soft text-danger';
  return status === 'DELIVERED' ? 'bg-success-soft text-success' : 'bg-primary-soft text-primary';
};

const JOURNEY = ['PLACED', 'CONFIRMED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED'];

/** The steps a live order has not reached yet. A closed order has none. */
function remainingSteps(status) {
  if (status === 'CANCELLED') return [];
  return JOURNEY.slice(JOURNEY.indexOf(status === 'DELIVERY_FAILED' ? 'OUT_FOR_DELIVERY' : status) + 1);
}

/** Everything that happened to the order, oldest first, then what is still to come. */
export function OrderTimeline({ order }) {
  const events = buildTimeline(order);
  const remaining = remainingSteps(order.orderStatus);
  return (
    <Card title="Order timeline">
      <ol>
        {events.map((event, index) => (
          <li key={`${event.kind}-${event.at}-${index}`} className="relative flex gap-3 pb-5 last:pb-0">
            {index < events.length - 1 || remaining.length ? <span aria-hidden="true" className="absolute bottom-0 left-4 top-8 w-0.5 -translate-x-1/2 bg-line" /> : null}
            <span aria-hidden="true" className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full', tone(event))}>
              <Icon name={event.kind === 'payment' ? 'rupee' : ICONS[event.status]} className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="font-semibold text-fg">{event.title}</p>
                <time dateTime={event.at} className="text-xs font-medium tabular-nums text-fg">{formatDateTime(event.at)}</time>
              </div>
              <p className="text-xs text-muted">
                by {event.by}
                {event.after ? ` · ${event.after} after the previous step` : ''}
              </p>
              {event.note ? <p className="mt-1.5 break-words rounded-lg bg-bg px-3 py-2 text-fg">“{event.note}”</p> : null}
            </div>
          </li>
        ))}
        {remaining.map((status, index) => (
          <li key={status} className="relative flex items-center gap-3 pb-5 last:pb-0">
            {index < remaining.length - 1 ? <span aria-hidden="true" className="absolute bottom-0 left-4 top-8 w-0.5 -translate-x-1/2 bg-line" /> : null}
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-line text-muted">
              <Icon name={ICONS[status]} className="h-4 w-4" />
            </span>
            <p className="text-sm text-muted">{ORDER_STATUS_LABEL[status]} · not yet</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}
