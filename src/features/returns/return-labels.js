export const RETURN_KIND_LABEL = { RETURN_ONLY: 'Return only', REFUND_ONLY: 'Refund only', RETURN_REFUND: 'Return and refund' };

/** What each case state means to the shop, in plain words. */
export const RETURN_STATUS_LABEL = { REQUESTED: 'Needs review', APPROVED: 'Approved: refund to pay', REJECTED: 'Rejected', COMPLETED: 'Refunded' };
export const RETURN_STATUS_TONE = { REQUESTED: 'warning', APPROVED: 'info', REJECTED: 'neutral', COMPLETED: 'success' };
/** Short labels for the small badge on an order or a customer row. */
export const RETURN_BADGE_LABEL = { REQUESTED: 'Return to review', APPROVED: 'Refund to pay', REJECTED: 'Return rejected', COMPLETED: 'Refunded' };
