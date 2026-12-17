/** How money moved, in the shop's words. The backend's PaymentEntryMethod values. */
export const PAYMENT_METHODS = ['CASH', 'UPI', 'BANK_TRANSFER', 'CARD', 'OTHER'];
export const PAYMENT_METHOD_LABEL = { CASH: 'Cash', UPI: 'UPI', BANK_TRANSFER: 'Bank transfer', CARD: 'Card', OTHER: 'Other' };

/** One payment entry's kind: money in, an advance given back, or a mistake cancelled. */
export const PAYMENT_KIND_LABEL = { RECEIVED: 'Received', REFUNDED: 'Advance refunded', REVERSED: 'Reversed (mistake)' };

/** A rider's cash entries. Positive adds to the cash they hold, negative takes from it. */
export const CASH_ENTRY_LABEL = {
  COD_COLLECTED: 'Cash collected',
  REFUND_PAID: 'Refund handed out',
  HANDOVER: 'Handed to the shop',
  CORRECTION: 'Correction',
};
