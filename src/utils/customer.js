const DAY = 86_400_000;

/** A customer who has not ordered for this many days counts as lapsed. */
export const LAPSED_DAYS = 60;

export const customerInitials = (name) =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || '?';

/** "Today", "Yesterday", "5 days ago", "3 months ago". `now` is passed in so render stays pure. */
export function timeAgo(iso, now) {
  if (!iso) return null;
  const days = Math.floor((now - new Date(iso).getTime()) / DAY);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 31) return `${days} days ago`;
  const months = Math.floor(days / 30);
  return months < 12 ? `${months} ${months === 1 ? 'month' : 'months'} ago` : `${Math.floor(months / 12)} y ago`;
}

/** The tags worth showing next to a customer: who they are to the shop right now. */
export const FLAG_LABEL = { NONE: 'Normal', RISKY_COD: 'Risky for cash on delivery', BLOCKED: 'Blocked' };
export const FLAG_TAG = {
  RISKY_COD: { label: 'Risky COD', tone: 'warning', hint: 'You marked this customer as risky for cash on delivery. They can still order.' },
  BLOCKED: { label: 'Blocked', tone: 'danger', hint: 'You blocked this customer. They cannot place new orders.' },
};

export function customerTags(customer, now) {
  const tags = [];
  if (FLAG_TAG[customer.flag]) tags.push(FLAG_TAG[customer.flag]);
  if (customer.orderCount === 0) {
    tags.push({ label: 'No orders yet', tone: 'neutral', hint: 'Signed up but has not placed an order.' });
    return tags;
  }
  if (customer.openOrderCount > 0) tags.push({ label: 'Order in progress', tone: 'primary', hint: 'Has an order that is placed, confirmed, packed or out for delivery.' });
  if (customer.cashPendingPaise > 0) tags.push({ label: 'Owes cash', tone: 'warning', hint: 'Has delivered orders whose cash is not yet marked collected.' });
  if (customer.openReturnCount > 0) tags.push({ label: 'Return pending', tone: 'warning', hint: 'Has a return or refund case that still needs you: to review, or approved but not yet paid back.' });
  if (customer.orderCount >= 5) tags.push({ label: 'Regular', tone: 'success', hint: '5 or more orders in total.' });
  else if (customer.orderCount >= 2) tags.push({ label: 'Repeat', tone: 'success', hint: '2 to 4 orders in total.' });
  else tags.push({ label: 'First order', tone: 'info', hint: 'Has placed exactly one order.' });
  if (customer.lastOrderAt && now - new Date(customer.lastOrderAt).getTime() > LAPSED_DAYS * DAY) tags.push({ label: 'Lapsed', tone: 'danger', hint: `Last order was more than ${LAPSED_DAYS} days ago.` });
  return tags;
}

/** A WhatsApp chat link for an Indian mobile number, or null when it does not look like one. */
export function whatsAppLink(mobile) {
  const digits = String(mobile).replace(/\D/g, '');
  const national = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(national) ? `https://wa.me/91${national}` : null;
}
