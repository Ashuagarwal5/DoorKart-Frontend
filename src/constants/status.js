/**
 * How statuses are SHOWN: labels and colours. Which status an order may move to is never
 * decided here; the server sends `allowedNextStatuses` and the panel offers only those.
 */

export const ORDER_STATUS_LABEL = {
  PLACED: 'Placed',
  CONFIRMED: 'Confirmed',
  PACKED: 'Packed',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  DELIVERY_FAILED: 'Delivery failed',
};

export const ORDER_STATUS_TONE = {
  PLACED: 'info',
  CONFIRMED: 'primary',
  PACKED: 'primary',
  OUT_FOR_DELIVERY: 'warning',
  DELIVERED: 'success',
  CANCELLED: 'danger',
  DELIVERY_FAILED: 'danger',
};

/** Who closed a cancelled order, as the server reports it in `cancelledBy`. */
export const CANCELLED_BY_LABEL = {
  CUSTOMER: 'Cancelled by customer',
  SHOP: 'Cancelled by admin',
  REJECTED: 'Rejected',
  EXPIRED: 'Cancelled automatically',
};

export const PAYMENT_STATUS_LABEL = {
  PENDING: 'Pending',
  COLLECTED: 'Collected',
  REFUNDED: 'Refunded',
};

export const PAYMENT_STATUS_TONE = {
  PENDING: 'warning',
  COLLECTED: 'success',
  REFUNDED: 'neutral',
};

/** What the button for moving an order to each status says, and how serious it looks. */
export const ORDER_ACTION = {
  PLACED: { label: 'Mark as placed', variant: 'secondary' },
  CONFIRMED: { label: 'Confirm order', variant: 'primary' },
  PACKED: { label: 'Mark as packed', variant: 'primary' },
  OUT_FOR_DELIVERY: { label: 'Send out for delivery', variant: 'primary' },
  DELIVERED: { label: 'Mark as delivered', variant: 'primary' },
  CANCELLED: { label: 'Cancel order', variant: 'danger' },
  DELIVERY_FAILED: { label: 'Delivery failed', variant: 'secondary' },
};

/** The same move reads differently depending on where the order is now. */
const ACTION_FROM = {
  PLACED: { CONFIRMED: { label: 'Approve order', short: 'Approve' }, CANCELLED: { label: 'Reject order', short: 'Reject' } },
  DELIVERY_FAILED: { OUT_FOR_DELIVERY: { label: 'Send out again', short: 'Resend' } },
};

const ACTION_SHORT = {
  CONFIRMED: 'Confirm',
  PACKED: 'Pack',
  OUT_FOR_DELIVERY: 'Send out',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancel',
  DELIVERY_FAILED: 'Failed',
};

export function orderAction(from, to) {
  return { ...ORDER_ACTION[to], short: ACTION_SHORT[to], ...ACTION_FROM[from]?.[to] };
}

/** Past tense for the confirmation toast. */
export const ORDER_ACTION_DONE = {
  PLACED: 'Order marked as placed.',
  CONFIRMED: 'Order confirmed.',
  PACKED: 'Order packed.',
  OUT_FOR_DELIVERY: 'Order sent out for delivery.',
  DELIVERED: 'Order delivered.',
  CANCELLED: 'Order cancelled.',
  DELIVERY_FAILED: 'Delivery marked as failed.',
};

export const ORDER_STATUSES = [
  'PLACED',
  'CONFIRMED',
  'PACKED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
  'DELIVERY_FAILED',
];

export const PAYMENT_STATUSES = ['PENDING', 'COLLECTED', 'REFUNDED'];
