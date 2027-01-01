import { describe, expect, it } from 'vitest';

import { CUSTOMER_REASON_LABEL, customerReasonLabel, REQUESTED_BY_LABEL, RETURN_BADGE_LABEL, RETURN_STATUS_LABEL, RETURN_STATUS_TONE, nextStep } from './return-labels';

describe('return labels for customer requests', () => {
  it('names every status, including a request the customer withdrew', () => {
    for (const status of ['REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED', 'WITHDRAWN']) {
      expect(RETURN_STATUS_LABEL[status]).toBeTruthy();
      expect(RETURN_STATUS_TONE[status]).toBeTruthy();
      expect(RETURN_BADGE_LABEL[status]).toBeTruthy();
    }
    expect(RETURN_STATUS_LABEL.WITHDRAWN).toBe('Withdrawn');
  });

  it('names who opened a case and every reason a customer can pick', () => {
    expect(REQUESTED_BY_LABEL).toEqual({ CUSTOMER: 'Requested by customer', SHOP: 'Opened by the shop' });
    expect(Object.keys(CUSTOMER_REASON_LABEL).sort()).toEqual(['DAMAGED', 'NOT_AS_DESCRIBED', 'NO_LONGER_NEEDED', 'OTHER', 'WRONG_ITEM']);
    // A replacement has two more.
    expect(['DAMAGED', 'DEFECTIVE', 'MISSING_PARTS'].map(customerReasonLabel)).toEqual(['Damaged or broken', 'Not working', 'Parts missing']);
  });

  it('says what the shop does next: review a customer request, nothing for a withdrawn one', () => {
    expect(nextStep({ status: 'REQUESTED', requestedBy: 'CUSTOMER' })).toEqual({ text: 'Customer asked in the app: review, then approve or reject', urgent: true });
    expect(nextStep({ status: 'REQUESTED', requestedBy: 'SHOP' })).toEqual({ text: 'Review it, then approve or reject', urgent: true });
    expect(nextStep({ status: 'WITHDRAWN', requestedBy: 'CUSTOMER' })).toEqual({ text: 'Withdrawn by the customer', urgent: false });
  });
});
