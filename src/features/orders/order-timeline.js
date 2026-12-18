import { ORDER_STATUS_LABEL } from '@/constants/status';

/**
 * Reads an order's history, from the list (`byCustomer`) or the order's own page (`changedBy`).
 * It only describes what already happened; what may happen next comes from the server.
 */

// An automatic entry (an unconfirmed order cancelled after the time set in Settings) has no admin either.
const byCustomer = (entry) => entry.byCustomer ?? (!entry.changedBy && !entry.automatic);

/** The entry for the status the order is in now. A status can repeat, so the latest one wins. */
export function currentEntry(order) {
  return (order.statusHistory ?? []).findLast((entry) => entry.status === order.orderStatus);
}

/** A cancelled order is "Rejected" when the shop turned it down before ever accepting it. */
function isRejection(history, index) {
  const entry = history[index];
  return entry.status === 'CANCELLED' && !byCustomer(entry) && !entry.automatic && history[index - 1]?.status === 'PLACED';
}

export function entryTitle(history, index) {
  const entry = history[index];
  if (entry.status === 'CANCELLED') {
    if (entry.automatic) return 'Cancelled automatically';
    if (isRejection(history, index)) return 'Rejected';
    return byCustomer(entry) ? 'Cancelled by customer' : 'Cancelled by admin';
  }
  if (entry.status === 'CONFIRMED' && history[index - 1]?.status === 'PLACED') return 'Approved';
  // Going back from delivered is the super admin's correction, not a new trip.
  if (entry.status === 'OUT_FOR_DELIVERY' && history[index - 1]?.status === 'DELIVERED') return 'Delivery reopened';
  if (entry.status === 'OUT_FOR_DELIVERY' && history[index - 1]?.status === 'DELIVERY_FAILED') return 'Sent out again';
  return ORDER_STATUS_LABEL[entry.status];
}

/** What the status badge says. */
export function statusLabel(order) {
  const history = order.statusHistory ?? [];
  const index = history.findLastIndex((entry) => entry.status === order.orderStatus);
  return order.orderStatus === 'CANCELLED' && index >= 0 ? entryTitle(history, index) : ORDER_STATUS_LABEL[order.orderStatus];
}

/** "45 min", "3 h 5 min" or "2 days 4 h". */
export function formatDuration(from, to) {
  const minutes = Math.floor((new Date(to) - new Date(from)) / 60000);
  if (!Number.isFinite(minutes) || minutes < 0) return '';
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  const unit = days === 1 ? 'day' : 'days';
  return hours % 24 ? `${days} ${unit} ${hours % 24} h` : `${days} ${unit}`;
}

const PAYMENT_TITLE = { COLLECTED: 'Cash collected', PENDING: 'Cash collection undone', REFUNDED: 'Cash refunded' };

/** Status changes and cash events in the order they happened, each with the time since the one before. */
export function buildTimeline(order) {
  const history = order.statusHistory ?? [];
  const events = [
    ...history.map((entry, index) => ({
      kind: 'status',
      status: entry.status,
      title: entryTitle(history, index),
      at: entry.createdAt,
      by: entry.automatic ? 'Automatic' : byCustomer(entry) ? 'Customer' : entry.changedBy?.name ?? 'Shop',
      note: entry.note,
    })),
    ...(order.paymentHistory ?? []).map((entry) => ({
      kind: 'payment',
      status: entry.toStatus,
      title: PAYMENT_TITLE[entry.toStatus],
      at: entry.createdAt,
      by: entry.changedBy?.name ?? 'Shop',
      note: entry.note,
    })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at));
  return events.map((event, index) => ({ ...event, after: index ? formatDuration(events[index - 1].at, event.at) : '' }));
}
