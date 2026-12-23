import { describe, expect, it } from 'vitest';

import { waitingNote } from '@/features/inventory/waiting-note';

const product = { waitingCount: 4, availableQuantity: 0, minOrderQuantity: 1, allowBackorder: false, isActive: true };

describe('waitingNote', () => {
  it('says nothing when nobody waits, or the backend does not count yet', () => {
    expect(waitingNote({ ...product, waitingCount: 0 }, 5)).toBeNull();
    expect(waitingNote({ ...product, waitingCount: undefined }, 5)).toBeNull();
  });

  it('promises the message only for a change that makes the product orderable', () => {
    expect(waitingNote(product, 5)).toMatch(/^4 customers asked .*about 5 minutes after you save/);
    expect(waitingNote({ ...product, waitingCount: 1 }, 5)).toMatch(/^1 customer asked/);
    expect(waitingNote(product, null)).toBe('4 customers asked to be told when this is back.');
    expect(waitingNote({ ...product, availableQuantity: -3 }, 3)).not.toMatch(/minutes/);
  });

  it('knows the smallest order, a hidden product and one that is back already', () => {
    expect(waitingNote({ ...product, minOrderQuantity: 6 }, 5)).toMatch(/at least 6/);
    expect(waitingNote({ ...product, minOrderQuantity: 6 }, 6)).toMatch(/after you save/);
    expect(waitingNote({ ...product, isActive: false }, 5)).toMatch(/visible in the shop again/);
    expect(waitingNote({ ...product, availableQuantity: 2 }, 5)).toMatch(/can be ordered now/);
    // Taking the stock away again, before anyone was told.
    expect(waitingNote({ ...product, availableQuantity: 2 }, -2)).not.toMatch(/minutes/);
  });
});
