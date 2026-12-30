import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icons';
import { CANCELLED_BY_LABEL, ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from '@/constants/status';
import { CustomerContact } from '@/features/orders/customer-contact';
import { customerInitials, customerTags } from '@/utils/customer';
import { cn } from '@/utils/cn';
import { formatDate } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

/** A warning above the order when the shop has flagged this customer, so it is seen before acting. */
export function CustomerFlagNotice({ order }) {
  const customer = order.customer;
  if (!customer || customer.flag === 'NONE') return null;
  const blocked = customer.flag === 'BLOCKED';
  return (
    <div role="status" className={cn('flex flex-wrap items-center gap-3 rounded-2xl border p-4 print:hidden', blocked ? 'border-danger/30 bg-danger-soft' : 'border-warning/30 bg-warning-soft')}>
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface', blocked ? 'text-danger' : 'text-warning')}><Icon name="alert" /></span>
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm font-bold', blocked ? 'text-danger' : 'text-warning')}>
          {blocked ? 'This customer is blocked' : 'This customer is risky for cash on delivery'}
        </p>
        <p className="break-words text-sm text-fg">{customer.flagNote}</p>
      </div>
      <Link href={`/customers/${order.customerId}`} className="text-sm font-semibold text-primary hover:underline">Manage customer</Link>
    </div>
  );
}

function Mini({ label, value, tone }) {
  return (
    <div className="rounded-xl bg-bg px-3 py-2">
      <p className="text-[11px] font-medium text-muted">{label}</p>
      <p className={cn('text-sm font-bold tabular-nums text-fg', tone)}>{value}</p>
    </div>
  );
}

/** Who the customer is to the shop: how they buy, what they owe, and their other orders. */
export function OrderCustomerCard({ order }) {
  const customer = order.customer;
  const tags = customer
    ? customerTags({ orderCount: customer.orderCount, openOrderCount: 0, cashPendingPaise: customer.cashPendingPaise, lastOrderAt: null, flag: customer.flag, openReturnCount: 0 }, 0)
    : [];
  return (
    <Card title="Customer">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary">
          {customerInitials(order.customerName)}
        </span>
        <div className="min-w-0">
          <Link href={`/customers/${order.customerId}`} className="break-words font-semibold text-primary hover:underline">{order.customerName}</Link>
          <p className="text-sm text-muted">{order.customerPhone}</p>
          {customer?.since ? <p className="text-xs text-muted">Customer since {formatDate(customer.since)}</p> : null}
        </div>
      </div>

      {tags.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-1">
          {tags.map((tag) => <span key={tag.label} title={tag.hint}><Badge tone={tag.tone}>{tag.label}</Badge></span>)}
        </div>
      ) : null}

      {customer ? (
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Mini label="Orders" value={customer.orderCount} />
          <Mini label="Spent" value={formatCurrency(customer.totalSpendPaise)} />
          <Mini label="Cash owed" value={formatCurrency(customer.cashPendingPaise)} tone={customer.cashPendingPaise > 0 ? 'text-warning' : undefined} />
        </div>
      ) : null}
      {customer && customer.cancelledCount > 0 ? <p className="mt-2 text-xs text-muted">{customer.cancelledCount} of their orders were cancelled.</p> : null}

      <CustomerContact order={order} />

      {customer && customer.otherOrders.length > 0 ? (
        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Other orders</p>
          <ul className="space-y-3">
            {customer.otherOrders.map((other) => (
              <li key={other.id} className="text-sm">
                {/* The status has its own line: beside the number, a long one pushed the price out of this narrow card. */}
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2">
                  <Link href={`/orders/${other.id}`} className="whitespace-nowrap font-medium text-primary hover:underline">{other.orderNumber}</Link>
                  <span className="ml-auto tabular-nums text-fg">{formatCurrency(other.grandTotalPaise)}</span>
                </div>
                <Badge tone={ORDER_STATUS_TONE[other.orderStatus]}>{other.cancelledBy ? CANCELLED_BY_LABEL[other.cancelledBy] : ORDER_STATUS_LABEL[other.orderStatus]}</Badge>
              </li>
            ))}
          </ul>
          <Link href={`/customers/${order.customerId}`} className="mt-3 inline-block text-xs font-semibold text-primary hover:underline">All orders by {order.customerName.split(/\s+/)[0]}</Link>
        </div>
      ) : null}
    </Card>
  );
}
