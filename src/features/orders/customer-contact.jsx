'use client';

import { Icon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { copyText } from '@/utils/clipboard';
import { formatCurrency } from '@/utils/money';
import { whatsAppLink } from '@/utils/customer';

const ACTION =
  'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-fg hover:bg-bg';

/** The address block as plain text, for pasting into a message or a delivery note. */
export function addressText(order) {
  const address = order.deliveryAddress;
  return [
    order.customerName,
    order.customerPhone,
    address.addressLine1,
    address.addressLine2,
    address.landmark ? `Landmark: ${address.landmark}` : null,
    `${address.area}, ${address.city} - ${address.pincode}`,
    address.state,
    address.deliveryInstructions ? `Delivery note: ${address.deliveryInstructions}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}

/** A message that fits where the order is now, ready to send from WhatsApp. */
export function whatsAppMessage(order) {
  const first = order.customerName.trim().split(/\s+/)[0];
  const total = formatCurrency(order.grandTotalPaise);
  const ref = `order ${order.orderNumber}`;
  switch (order.orderStatus) {
    case 'PLACED':
      return `Hi ${first}, we received your DoorKart ${ref} for ${total}. We will confirm it shortly.`;
    case 'CONFIRMED':
      return `Hi ${first}, your DoorKart ${ref} is confirmed and being prepared.`;
    case 'PACKED':
      return `Hi ${first}, your DoorKart ${ref} is packed and will go out for delivery soon.`;
    case 'OUT_FOR_DELIVERY':
      return `Hi ${first}, your DoorKart ${ref} is out for delivery. Please keep ${total} ready in cash.`;
    case 'DELIVERED':
      return `Hi ${first}, your DoorKart ${ref} was delivered. Thank you for shopping with us!`;
    case 'DELIVERY_FAILED':
      return `Hi ${first}, we could not deliver your DoorKart ${ref}. When would be a good time to try again?`;
    default:
      return `Hi ${first}, your DoorKart ${ref} was cancelled. Please contact us if you have any questions.`;
  }
}

/** Quick ways to reach the customer and to carry the address to the delivery. Hidden when printing. */
export function CustomerContact({ order }) {
  const toast = useToast();
  const link = whatsAppLink(order.customerPhone);

  const copy = async (text, done) => {
    try {
      await copyText(text);
      toast.success(done);
    } catch {
      toast.error('Could not copy. Select the text and copy it by hand.');
    }
  };

  return (
    <div className="mt-4 flex flex-wrap gap-2 print:hidden">
      <a href={`tel:${order.customerPhone}`} className={ACTION}>
        <Icon name="call" className="h-4 w-4" /> Call
      </a>
      {link ? (
        <a href={`${link}?text=${encodeURIComponent(whatsAppMessage(order))}`} target="_blank" rel="noopener noreferrer" className={ACTION} title="Opens WhatsApp with a message for this step">
          <Icon name="whatsapp" className="h-4 w-4 text-success" /> WhatsApp
        </a>
      ) : null}
      <button type="button" onClick={() => copy(order.customerPhone, 'Number copied.')} className={ACTION}>
        <Icon name="link" className="h-4 w-4" /> Copy number
      </button>
    </div>
  );
}
