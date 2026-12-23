import { describe, expect, it } from 'vitest';

import { changesOf, describeDiscount, describeRules, readForm, summarize, toForm } from '@/features/coupons/coupon-model';

const typed = (overrides = {}) => ({ ...toForm(null), code: 'welcome50', amount: '50', minimumOrder: '499', startsOn: '2027-01-01', endsOn: '2027-01-31', maxUses: '100', ...overrides });

describe('readForm', () => {
  it('turns what was typed into what the server takes', () => {
    expect(readForm(typed())).toMatchObject({
      errors: {},
      input: { code: 'WELCOME50', type: 'AMOUNT', amountPaise: 5000, percent: null, maxDiscountPaise: null, minimumOrderPaise: 49900, maxUses: 100, usesPerCustomer: 1, firstOrderOnly: false, isPublic: true },
    });
  });

  it('forgets the values of the other kind of discount', () => {
    expect(readForm(typed({ type: 'PERCENT', percent: '10', maxDiscount: '100' })).input).toMatchObject({ amountPaise: null, percent: 10, maxDiscountPaise: 10000 });
  });

  it('names every field that is wrong and sends nothing', () => {
    const { errors, input } = readForm(toForm(null));
    expect(input).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(['amountPaise', 'code', 'endsOn', 'maxUses']);
    expect(Object.keys(readForm(typed({ type: 'PERCENT', percent: '95' })).errors)).toEqual(['percent', 'maxDiscountPaise']);
    expect(readForm(typed({ endsOn: '2026-12-31' })).errors).toHaveProperty('endsOn');
    expect(readForm(typed({ usesPerCustomer: '101' })).errors).toHaveProperty('usesPerCustomer');
    expect(readForm(typed({ amount: '0.50' })).errors).toHaveProperty('amountPaise');
  });

  it('makes a first-order coupon once per customer', () => {
    expect(readForm(typed({ firstOrderOnly: true, usesPerCustomer: '5' })).input).toMatchObject({ firstOrderOnly: true, usesPerCustomer: 1 });
  });
});

describe('editing', () => {
  it('sends only what changed', () => {
    const { input } = readForm(typed());
    const saved = { id: 'c1', ...input };
    expect(changesOf(saved, readForm(toForm(saved)).input)).toEqual({});
    expect(changesOf(saved, readForm({ ...toForm(saved), maxUses: '200' }).input)).toEqual({ maxUses: 200 });
  });
});

describe('what the shop is told', () => {
  it('shows the most the coupon can cost', () => {
    expect(summarize(readForm(typed()))).toMatchObject({ offer: '₹50 off. Orders of ₹499 or more, once per customer.', largestCostPaise: 500000, isRisky: false });
    expect(summarize(readForm(typed({ type: 'PERCENT', percent: '10', maxDiscount: '100', maxUses: '200' }))).largestCostPaise).toBe(2000000);
    expect(summarize(readForm(toForm(null)))).toEqual({ offer: null, largestCostPaise: null, isRisky: false });
  });

  it('warns when a small order could cost almost nothing', () => {
    expect(summarize(readForm(typed({ minimumOrder: '' }))).isRisky).toBe(true);
    expect(summarize(readForm(typed({ minimumOrder: '50' }))).isRisky).toBe(true);
  });

  it('describes a saved coupon', () => {
    const coupon = { type: 'PERCENT', percent: 10, maxDiscountPaise: 10000, minimumOrderPaise: 0, usesPerCustomer: 3, firstOrderOnly: false };
    expect(describeDiscount(coupon)).toBe('10% off, up to ₹100');
    expect(describeRules(coupon)).toBe('Any order, 3 times per customer');
    expect(describeRules({ ...coupon, firstOrderOnly: true, usesPerCustomer: 1 })).toBe('Any order, first order only');
  });
});
