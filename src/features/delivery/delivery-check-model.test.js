import { describe, expect, it } from 'vitest';

import { assistReasons, codeDigits, codeState, goodsCheckInput, resendWait } from './delivery-check-model';

const now = Date.parse('2026-12-28T10:00:00.000Z');
const at = (seconds) => new Date(now + seconds * 1000).toISOString();

describe('codeState', () => {
  it('shows nothing when no code applies', () => expect(codeState(null, now)).toBeNull());
  it('counts a code that ran out on screen as expired', () => {
    expect(codeState({ state: 'SENT', expiresAt: at(1) }, now)).toBe('SENT');
    expect(codeState({ state: 'SENT', expiresAt: at(0) }, now)).toBe('EXPIRED');
  });
  it('keeps the other states as the server gave them', () => expect(codeState({ state: 'VERIFIED', expiresAt: at(-5) }, now)).toBe('VERIFIED'));
});

describe('resendWait', () => {
  it('counts down to zero', () => {
    expect(resendWait({ resendAt: at(12.4) }, now)).toBe(13);
    expect(resendWait({ resendAt: at(-1) }, now)).toBe(0);
    expect(resendWait({ resendAt: null }, now)).toBe(0);
  });
});

describe('codeDigits', () => {
  it('keeps the first six digits', () => {
    expect(codeDigits('123 456')).toBe('123456');
    expect(codeDigits('12a')).toBe('12');
    expect(codeDigits('12345678')).toBe('123456');
  });
});

describe('assistReasons', () => {
  it('offers only what fits the order', () => {
    expect(assistReasons({ canSend: false, state: 'NOT_SENT' })).toEqual(['NO_ACCOUNT']);
    expect(assistReasons({ canSend: true, state: 'NOT_SENT' })).toEqual(['NO_INTERNET']);
    expect(assistReasons({ canSend: true, state: 'LOCKED' })).toEqual(['CODE_NOT_USABLE', 'NO_INTERNET']);
    expect(assistReasons({ canSend: true, state: 'NOT_SENT' }, [{ method: 'CODE' }])).toEqual(['CODE_NOT_USABLE', 'NO_INTERNET']);
    expect(assistReasons(null)).toEqual([]);
  });
});

describe('goodsCheckInput', () => {
  const goods = [{ productId: 'a', name: 'Notebook', quantity: 3, spareQuantity: 1 }, { productId: 'b', name: 'Pen', quantity: 1, spareQuantity: 0 }];

  it('counts an empty box as nothing damaged', () => {
    expect(goodsCheckInput(goods, { a: '1' }, 'KEEP')).toEqual({ items: [{ productId: 'a', backToStock: 2, writeOff: 1 }, { productId: 'b', backToStock: 1, writeOff: 0 }] });
  });
  it('refuses more than the order had, and anything that is not a whole number', () => {
    expect(goodsCheckInput(goods, { a: '4' }, 'CANCEL').problem).toContain('from 0 to 3');
    expect(goodsCheckInput(goods, { a: '1.5' }, 'CANCEL').problem).toContain('Notebook');
    expect(goodsCheckInput(goods, { a: '-1' }, 'CANCEL').problem).toContain('Notebook');
  });
  it('keeps the order only while other stock can replace the damaged ones', () => {
    expect(goodsCheckInput(goods, { a: '2' }, 'KEEP').problem).toContain('only 1 other in stock');
    expect(goodsCheckInput(goods, { a: '2' }, 'CANCEL').items).toHaveLength(2);
  });
});
