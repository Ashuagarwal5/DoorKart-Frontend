import { formatDateTime } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

/**
 * The paper handed over with a delivery. It is on screen only when printing. It is a plain
 * bill, not a GST tax invoice: there is no GSTIN or tax breakup.
 */
export function OrderBill({ order }) {
  const address = order.deliveryAddress;
  const { shop } = order;
  const isCancelled = order.orderStatus === 'CANCELLED';
  const isPaid = order.paymentStatus === 'COLLECTED';
  const isReplacement = order.kind === 'REPLACEMENT';

  return (
    <article className="hidden text-[12px] leading-snug text-black print:block">
      <header className="flex items-start justify-between gap-6 border-b-2 border-black pb-3">
        <div>
          <p className="text-xl font-bold">DoorKart</p>
          {shop?.address ? <p>{shop.address}</p> : null}
          {shop?.phone ? <p>Phone: {shop.phone}</p> : null}
          {shop?.email ? <p>{shop.email}</p> : null}
        </div>
        <div className="text-right">
          <p className="text-lg font-bold uppercase">{isCancelled ? 'Cancelled order' : isReplacement ? 'Replacement' : 'Bill'}</p>
          <p className="font-semibold">{order.orderNumber}</p>
          {isReplacement ? <p>For order {order.replacement.originalOrder.orderNumber}</p> : null}
          <p>{formatDateTime(order.createdAt)}</p>
        </div>
      </header>

      <section className="py-3">
        <p className="font-bold">Deliver to</p>
        <p>
          {order.customerName} · {order.customerPhone}
        </p>
        <p>
          {[address.addressLine1, address.addressLine2, address.landmark, address.area, address.city, address.pincode]
            .filter(Boolean)
            .join(', ')}
        </p>
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-y border-black text-left">
            <th className="py-1.5 pr-2">#</th>
            <th className="py-1.5 pr-2">Item</th>
            <th className="py-1.5 pr-2 text-right">Qty</th>
            <th className="py-1.5 pr-2 text-right">Rate</th>
            <th className="py-1.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item, index) => (
            <tr key={item.id} className="break-inside-avoid border-b border-neutral-300 align-top">
              <td className="py-1.5 pr-2">{index + 1}</td>
              <td className="py-1.5 pr-2">
                {item.productName}
                {item.packLabel ? ` - ${item.packLabel}` : ''}
                {item.components?.length > 1 ? (
                  <span className="block text-[11px]">
                    {item.components.map((c) => `${c.productName} × ${c.unitsPerPack}`).join(', ')}
                  </span>
                ) : null}
              </td>
              <td className="py-1.5 pr-2 text-right">{item.quantity}</td>
              <td className="py-1.5 pr-2 text-right">{formatCurrency(item.unitPricePaise)}</td>
              <td className="py-1.5 text-right">{formatCurrency(item.lineTotalPaise)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="break-inside-avoid">
        <dl className="ml-auto mt-2 w-60 space-y-1">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatCurrency(order.subtotalPaise)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Delivery charge</dt>
            <dd>{order.deliveryChargePaise === 0 ? 'Free' : formatCurrency(order.deliveryChargePaise)}</dd>
          </div>
          {order.discountPaise > 0 ? (
            <div className="flex justify-between">
              <dt>{order.couponCode ? `Coupon ${order.couponCode}` : 'Discount'}</dt>
              <dd>-{formatCurrency(order.discountPaise)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between border-t-2 border-black pt-1 text-sm font-bold">
            <dt>Total</dt>
            <dd>{formatCurrency(order.grandTotalPaise)}</dd>
          </div>
        </dl>

        {isCancelled ? null : (
          <p className="mt-4 text-sm font-bold">
            {isReplacement ? `Replacement for order ${order.replacement.originalOrder.orderNumber}: nothing to pay` : isPaid ? 'Paid in cash' : `Cash on Delivery: collect ${formatCurrency(order.grandTotalPaise)}`}
          </p>
        )}

        <div className="mt-12 flex justify-between gap-6">
          <p className="w-48 border-t border-black pt-1">Received by</p>
          <p className="self-end">Thank you for shopping with us.</p>
        </div>
      </div>
    </article>
  );
}
