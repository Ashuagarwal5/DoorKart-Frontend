import { afterEach, describe, expect, it, vi } from 'vitest';

import { randomId } from '@/utils/random-id';

afterEach(() => vi.unstubAllGlobals());

describe('randomId', () => {
  it('makes version 4 UUIDs without crypto.randomUUID, as on a plain http address', () => {
    const real = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: (array) => real.getRandomValues(array) });
    const ids = [randomId(), randomId()];
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(ids[0]).not.toBe(ids[1]);
  });
});
