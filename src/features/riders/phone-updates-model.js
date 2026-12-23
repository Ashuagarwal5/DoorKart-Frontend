import { formatCurrency } from '../../utils/money.js';

/** Why the server refused the update, in the shop's words. Unknown codes get the general line. */
const REFUSED = {
  TASK_CHANGED: 'The order or pickup had changed before the update arrived.',
  ORDER_NOT_FOUND: 'The order was no longer on this rider’s list.',
  RETURN_NOT_FOUND: 'The pickup was no longer on this rider’s list.',
  INVALID_ORDER_TRANSITION: 'The order was no longer out for delivery.',
  PAYMENT_NOT_ALLOWED: 'The amount was more than was due on the order.',
  RETURN_CONFLICT: 'The pickup had changed, or its receipt number was already used.',
};
export const refusedBecause = (code) => REFUSED[code] ?? 'The server could not record it from the phone.';

export const actionText = (update) => (update.action === 'DELIVERED' ? `Collected ${formatCurrency(update.phoneAmountPaise)}` : `Refunded ${formatCurrency(update.phoneAmountPaise)} at the door`);

export const RESOLUTION_LABEL = {
  PAYMENT_RECORDED: 'Cash recorded on the order',
  REFUND_RECORDED: 'Refund recorded on the return',
  CORRECTION_RECORDED: 'Balance corrected',
  NO_MONEY_MOVED: 'No money moved',
};

/** The records that can close an update, as choices. `value` names the choice; `body` is what the server needs for it. */
export function settleChoices({ payments, refunds, corrections }) {
  return [
    ...payments.map((row) => ({ value: `payment:${row.id}`, label: `Cash payment of ${formatCurrency(row.amountPaise)}`, row, body: { resolution: 'PAYMENT_RECORDED', orderPaymentId: row.id } })),
    ...refunds.map((row) => ({
      value: `refund:${row.id}`, label: `Refund of ${formatCurrency(row.amountPaise)}${row.receiptNumber ? `, receipt ${row.receiptNumber}` : ''}`, row, body: { resolution: 'REFUND_RECORDED', cashEntryId: row.id },
    })),
    ...corrections.map((row) => ({ value: `correction:${row.id}`, label: `Correction of ${formatCurrency(row.amountPaise)}`, row, body: { resolution: 'CORRECTION_RECORDED', cashEntryId: row.id } })),
  ];
}

/** The difference between the phone's amount and the recorded one, or null when they agree (or nothing was recorded). */
export function amountDifference(phonePaise, recordedPaise) {
  if (recordedPaise === null || recordedPaise === undefined || recordedPaise === phonePaise) return null;
  const difference = formatCurrency(Math.abs(phonePaise - recordedPaise));
  return recordedPaise < phonePaise ? `${difference} less than the phone says` : `${difference} more than the phone says`;
}

/** What the shop must do first when nothing recorded fits yet. */
export const recordFirst = (update, riderName) =>
  update.action === 'DELIVERED'
    ? `If ${riderName} took this cash, open the order, add a cash payment and choose ${riderName} as the person who collected it. Then come back here.`
    : `If ${riderName} paid this refund, open the order and record the pickup with its receipt number. The pickup must be with ${riderName}, so move it back to them first if it is with someone else. If the refund is already recorded, a super admin can correct ${riderName}’s balance instead. Then come back here.`;
