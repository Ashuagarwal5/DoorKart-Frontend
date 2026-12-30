'use client';

import Link from 'next/link';
import { useState } from 'react';

import { buttonClass } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { Modal } from '@/components/ui/modal';
import { SearchInput } from '@/components/ui/search-input';
import { QueryView, TextSkeleton } from '@/components/ui/states';
import { PaymentStatusBadge } from '@/components/ui/status-badge';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchOrders } from '@/services/api/admin-api';
import { formatDate } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

import { ReturnBadge } from './return-badge';

/**
 * A case is always recorded on a delivered order, so starting one means finding that order.
 * The dialog lists recent delivered orders and opens the chosen one at its returns section.
 */
export function StartReturnDialog({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} wide title="Start a return, refund or replacement" description="Choose the delivered order it is for.">
      <OrderPicker onClose={onClose} />
    </Modal>
  );
}

function OrderPicker({ onClose }) {
  const [search, setSearch] = useState('');
  const orders = useApiQuery(`return-orders:${search}`, () => fetchOrders({ status: 'DELIVERED', kind: 'STANDARD', search: search || undefined, page: 1, limit: 8 }));

  return (
    <div className="space-y-3">
      <SearchInput label="Find a delivered order" placeholder="Order number, customer name or mobile" onSearch={setSearch} className="!max-w-none" />
      <QueryView query={orders} skeleton={<TextSkeleton lines={4} />}>
        {(data) =>
          data.items.length === 0 ? (
            <p className="rounded-xl bg-bg px-4 py-6 text-center text-sm text-muted">
              {search ? 'No delivered order matches that search.' : 'There are no delivered orders yet. A return can only be recorded once an order is delivered.'}
            </p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
              {data.items.map((order) => (
                <li key={order.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 hover:bg-primary-soft/20">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[13px] font-semibold text-fg">{order.orderNumber}</span>
                      <PaymentStatusBadge status={order.paymentStatus} />
                      {order.returns?.state ? <ReturnBadge returns={order.returns} /> : null}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {order.customerName} · {formatCurrency(order.grandTotalPaise)} · ordered {formatDate(order.createdAt)}
                    </p>
                  </div>
                  <Link href={`/orders/${order.id}#returns`} onClick={onClose} className={buttonClass({ size: 'sm', variant: 'primary' })}>
                    Open <Icon name="arrowRight" className="h-3.5 w-3.5" />
                  </Link>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
      <p className="flex items-start gap-1.5 text-xs text-muted">
        <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        A refund or a replacement needs the order’s payment recorded first. An order can have one open case at a time.
      </p>
    </div>
  );
}
