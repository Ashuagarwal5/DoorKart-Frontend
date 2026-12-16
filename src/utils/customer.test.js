import { describe, expect, it } from 'vitest';

import { customerTags, timeAgo, whatsAppLink } from '@/utils/customer';

const NOW = new Date('2026-12-15T12:00:00Z').getTime();
const base = { orderCount: 0, openOrderCount: 0, cashPendingPaise: 0, lastOrderAt: null };

describe('customer helpers', () => {
  it('describes how long ago in plain words', () => {
    expect(timeAgo('2026-12-15T08:00:00Z', NOW)).toBe('Today');
    expect(timeAgo('2026-12-14T08:00:00Z', NOW)).toBe('Yesterday');
    expect(timeAgo('2026-12-05T08:00:00Z', NOW)).toBe('10 days ago');
    expect(timeAgo('2026-09-01T08:00:00Z', NOW)).toBe('3 months ago');
    expect(timeAgo(null, NOW)).toBeNull();
  });

  it('tags customers by what they are to the shop', () => {
    expect(customerTags(base, NOW).map((t) => t.label)).toEqual(['No orders yet']);
    const owing = { ...base, orderCount: 2, cashPendingPaise: 500, lastOrderAt: '2026-12-10T00:00:00Z' };
    expect(customerTags(owing, NOW).map((t) => t.label)).toEqual(['Owes cash', 'Repeat']);
    const old = { ...base, orderCount: 1, lastOrderAt: '2026-08-01T00:00:00Z' };
    expect(customerTags(old, NOW).map((t) => t.label)).toEqual(['First order', 'Lapsed']);
  });

  it('puts a flag first', () => {
    const blocked = { ...base, orderCount: 2, flag: 'BLOCKED', lastOrderAt: '2026-12-10T00:00:00Z' };
    expect(customerTags(blocked, NOW)[0]).toMatchObject({ label: 'Blocked', tone: 'danger' });
  });

  it('builds WhatsApp links only for Indian mobiles', () => {
    expect(whatsAppLink('9876500001')).toBe('https://wa.me/919876500001');
    expect(whatsAppLink('+91 98765 00001')).toBe('https://wa.me/919876500001');
    expect(whatsAppLink('12345')).toBeNull();
  });

  it('says when a return or refund is waiting', () => {
    const base = { orderCount: 3, openOrderCount: 0, cashPendingPaise: 0, lastOrderAt: null, flag: 'NONE' };
    expect(customerTags({ ...base, openReturnCount: 1 }, Date.now()).map((tag) => tag.label)).toContain('Return pending');
    expect(customerTags({ ...base, openReturnCount: 0 }, Date.now()).map((tag) => tag.label)).not.toContain('Return pending');
  });
});
