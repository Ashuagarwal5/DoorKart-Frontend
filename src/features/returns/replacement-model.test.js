import { describe, expect, it } from 'vitest';

import { RETURN_KIND_LABEL, nextStep } from './return-labels';
import { FAULT_REASON_LABEL, replacementOptions } from './replacement-model';

const row = (changes = {}, order = {}) => ({
  kind: 'REPLACEMENT', status: 'APPROVED', goodsStage: 'WAITING', pickupAttempts: 0, approvedAmountPaise: 0, ...changes,
  replacement: { faultReason: 'DEFECTIVE', refundOfferedAt: null, order: { orderNumber: 'DK-2', orderStatus: 'CONFIRMED', awaitingStock: false, stockReady: null, goodsNeedChecking: false, ...order }, ...changes.replacement },
});

describe('replacementOptions', () => {
  it('starts with a decision, with a refund always possible', () => {
    expect(replacementOptions({ ...row(), status: 'REQUESTED' })).toEqual({ main: 'APPROVE_REPLACEMENT', others: ['CONVERT_TO_REFUND', 'REJECT'] });
  });

  it('collects and checks the faulty item first', () => {
    expect(replacementOptions(row())).toEqual({ main: 'SCHEDULE_PICKUP', others: ['PICK_UP', 'BROUGHT_IN', 'WAIT_FOR_STOCK', 'OFFER_REFUND', 'CONVERT_TO_REFUND', 'REJECT'] });
    expect(replacementOptions(row({ goodsStage: 'PICKUP_SCHEDULED' })).main).toBe('PICK_UP');
    // Once the item is at the shop it is given back, not simply rejected.
    const checking = replacementOptions(row({ goodsStage: 'PICKED_UP' }));
    expect(checking.main).toBe('RECEIVE');
    expect(checking.others).toContain('CLOSE_WITHOUT_REPLACEMENT');
    expect(checking.others).not.toContain('REJECT');
  });

  it('then moves on in the replacement order, or waits for stock', () => {
    expect(replacementOptions(row({ goodsStage: 'RECEIVED' })).main).toBeNull();
    expect(replacementOptions(row({ goodsStage: 'RECEIVED' }, { awaitingStock: true, stockReady: false })).main).toBe('RESERVE_STOCK');
    const arrived = replacementOptions(row({}, { awaitingStock: true, stockReady: true }));
    expect(arrived.main).toBe('RESERVE_STOCK');
    expect(arrived.others).toContain('SCHEDULE_PICKUP');
    expect(arrived.others).not.toContain('WAIT_FOR_STOCK');
  });

  it('offers no way to stop it once it has left, was delivered, or its refused goods wait to be checked', () => {
    for (const order of [{ orderStatus: 'OUT_FOR_DELIVERY' }, { orderStatus: 'DELIVERED' }, { orderStatus: 'DELIVERY_FAILED', goodsNeedChecking: true }]) {
      expect(replacementOptions(row({ goodsStage: 'RECEIVED' }, order))).toEqual({ main: null, others: [] });
    }
    expect(replacementOptions(row({ goodsStage: 'RECEIVED' }, { orderStatus: 'PACKED' })).others).toEqual(['OFFER_REFUND', 'CONVERT_TO_REFUND', 'CLOSE_WITHOUT_REPLACEMENT']);
  });

  it('offers a refund only once', () => {
    expect(replacementOptions(row({ replacement: { refundOfferedAt: '2026-12-30T10:00:00Z', order: { orderStatus: 'CONFIRMED', awaitingStock: true } } })).others).not.toContain('OFFER_REFUND');
  });
});

describe('nextStep for a replacement', () => {
  it('says what the shop does next', () => {
    const text = (...args) => nextStep(row(...args)).text;
    expect(text()).toBe('Plan a pickup, or take the goods at the shop');
    expect(text({ goodsStage: 'PICKED_UP' })).toBe('Check the faulty item');
    expect(text({ goodsStage: 'RECEIVED' })).toBe('Pack and send the replacement');
    expect(text({ goodsStage: 'RECEIVED' }, { awaitingStock: true, stockReady: false })).toBe('Get the item in stock, or offer a refund');
    expect(text({}, { awaitingStock: true, stockReady: true })).toContain('Stock has arrived');
    expect(text({ status: 'REJECTED' })).toBe('Closed without a replacement');
    expect(text({ status: 'COMPLETED' })).toBe('Done');
    expect(nextStep({ ...row(), status: 'REQUESTED', requestedBy: 'SHOP' }).text).toContain('replace, refund or reject');
  });

  it('has a name for the type and for every fault', () => {
    expect(RETURN_KIND_LABEL.REPLACEMENT).toBe('Replacement');
    expect(Object.keys(FAULT_REASON_LABEL).sort()).toEqual(['DAMAGED', 'DEFECTIVE', 'MISSING_PARTS', 'OTHER', 'WRONG_ITEM']);
  });
});
