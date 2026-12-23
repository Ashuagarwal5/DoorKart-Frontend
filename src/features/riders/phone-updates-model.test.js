import { describe, expect, it } from 'vitest';

import { actionText, amountDifference, recordFirst, refusedBecause, settleChoices } from './phone-updates-model.js';

describe('money updates from a rider\'s phone', () => {
  it('says what the rider did and why it was refused', () => {
    expect(actionText({ action: 'DELIVERED', phoneAmountPaise: 45000 })).toBe('Collected ₹450');
    expect(actionText({ action: 'PICKED_UP', phoneAmountPaise: 5050 })).toBe('Refunded ₹50.50 at the door');
    expect(refusedBecause('TASK_CHANGED')).toContain('had changed');
    expect(refusedBecause(null)).toBe(refusedBecause('SOMETHING_NEW'));
  });

  it('offers each matching record with exactly the fields the server needs', () => {
    const choices = settleChoices({ payments: [{ id: 'p1', amountPaise: 45000 }], refunds: [{ id: 'r1', amountPaise: 5000, receiptNumber: 'DOOR-7' }], corrections: [{ id: 'c1', amountPaise: 4000 }] });
    expect(choices.map((choice) => choice.body)).toEqual([
      { resolution: 'PAYMENT_RECORDED', orderPaymentId: 'p1' },
      { resolution: 'REFUND_RECORDED', cashEntryId: 'r1' },
      { resolution: 'CORRECTION_RECORDED', cashEntryId: 'c1' },
    ]);
    expect(choices[1].label).toBe('Refund of ₹50, receipt DOOR-7');
    expect(settleChoices({ payments: [], refunds: [], corrections: [] })).toEqual([]);
  });

  it('points out a different amount, and only then', () => {
    expect(amountDifference(45000, 45000)).toBeNull();
    expect(amountDifference(45000, null)).toBeNull();
    expect(amountDifference(45000, 40000)).toBe('₹50 less than the phone says');
    expect(amountDifference(45000, 46000)).toBe('₹10 more than the phone says');
  });

  it('tells the shop to record the money first, naming the rider', () => {
    expect(recordFirst({ action: 'DELIVERED' }, 'Ravi')).toContain('choose Ravi as the person who collected it');
    expect(recordFirst({ action: 'PICKED_UP' }, 'Ravi')).toContain('The pickup must be with Ravi');
  });
});
