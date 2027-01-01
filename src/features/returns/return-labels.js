import { FAULT_REASON_LABEL, replacementNextStep } from './replacement-model';

export const RETURN_KIND_LABEL = { RETURN_ONLY: 'Return only', REFUND_ONLY: 'Refund only', RETURN_REFUND: 'Return and refund', REPLACEMENT: 'Replacement' };

/** What each case state means to the shop, in plain words. */
export const RETURN_STATUS_LABEL = { REQUESTED: 'Needs review', APPROVED: 'In progress', REJECTED: 'Rejected', COMPLETED: 'Completed', WITHDRAWN: 'Withdrawn' };
export const RETURN_STATUS_TONE = { REQUESTED: 'warning', APPROVED: 'info', REJECTED: 'neutral', COMPLETED: 'success', WITHDRAWN: 'neutral' };
/** Short labels for the small badge on an order or a customer row. */
export const RETURN_BADGE_LABEL = { REQUESTED: 'Return to review', APPROVED: 'Return in progress', REJECTED: 'Return rejected', COMPLETED: 'Return completed', WITHDRAWN: 'Return withdrawn' };

/** Who opened a case: the customer from the app, or the shop for them. */
export const REQUESTED_BY_LABEL = { CUSTOMER: 'Requested by customer', SHOP: 'Opened by the shop' };
/** The reason a customer picked in the app. */
export const CUSTOMER_REASON_LABEL = {
  DAMAGED: 'Damaged or broken',
  WRONG_ITEM: 'Wrong item sent',
  NOT_AS_DESCRIBED: 'Not as described',
  NO_LONGER_NEEDED: 'No longer needed',
  OTHER: 'Other reason',
};
/** That reason in words. Some reasons only a replacement has, also once it became a refund. */
export const customerReasonLabel = (reason) => CUSTOMER_REASON_LABEL[reason] ?? FAULT_REASON_LABEL[reason] ?? reason;

/** Where the returned goods are. */
export const GOODS_STAGE_LABEL = {
  WAITING: 'With the customer',
  PICKUP_SCHEDULED: 'Pickup planned',
  PICKED_UP: 'Picked up',
  RECEIVED: 'Received and inspected',
};

/** A shop calendar day (IST) as YYYY-MM-DD, `days` days from today (negative for the past). */
export function shopDay(days = 0) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(Date.now() + days * 86_400_000)
  );
}

/** The shop day (YYYY-MM-DD) of an instant, such as a planned pickup. */
export function shopDayOf(iso) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

/** True while a refund is approved and not handed back yet. */
export const refundOwed = (row) => row.status === 'APPROVED' && (row.approvedAmountPaise ?? 0) > 0 && !row.refundPaidAt;

/**
 * What the shop has to do next for a case. The backend moves three tracks on their own (the decision,
 * where the goods are and the refund) and closes the case when every one that applies is done.
 */
export function nextStep(row) {
  const own = row.kind === 'REPLACEMENT' ? replacementNextStep(row) : null;
  if (own) return own;
  if (row.status === 'REQUESTED') {
    return { text: row.requestedBy === 'CUSTOMER' ? 'Customer asked in the app: review, then approve or reject' : 'Review it, then approve or reject', urgent: true };
  }
  if (row.status === 'WITHDRAWN') return { text: 'Withdrawn by the customer', urgent: false };
  if (row.status === 'COMPLETED') return { text: 'Done', urgent: false };
  if (row.status === 'REJECTED') return { text: 'Closed with no refund', urgent: false };
  if (row.kind !== 'REFUND_ONLY') {
    if (row.goodsStage === 'WAITING') {
      return { text: row.pickupAttempts > 0 ? 'Pickup missed: plan another one' : 'Plan a pickup, or take the goods at the shop', urgent: true };
    }
    if (row.goodsStage === 'PICKUP_SCHEDULED') {
      const day = shopDayOf(row.pickupScheduledFor);
      const when = day === shopDay(0) ? 'today' : day === shopDay(1) ? 'tomorrow' : null;
      if (day < shopDay(0)) return { text: 'Pickup overdue: mark it picked up or missed', urgent: true };
      return { text: `Pick up ${when ?? 'on the planned day'}${row.pickupSlot ? `, ${row.pickupSlot}` : ''}`, urgent: day <= shopDay(0) };
    }
    if (row.goodsStage === 'PICKED_UP') return { text: 'Inspect the returned goods', urgent: true };
  }
  if (refundOwed(row)) return { text: 'Hand the cash back, then record the receipt', urgent: true };
  return { text: 'Finishing up', urgent: false };
}
