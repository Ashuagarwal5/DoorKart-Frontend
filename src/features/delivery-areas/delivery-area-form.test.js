import { describe, expect, it } from 'vitest';

import { parsePincodes } from '@/features/delivery-areas/delivery-area-form-dialog';

describe('parsePincodes', () => {
  it('splits on commas, spaces, semicolons and new lines, each pincode once', () => {
    expect(parsePincodes('302019, 302020 302021;302022\n302019')).toEqual(['302019', '302020', '302021', '302022']);
    expect(parsePincodes('  ')).toEqual([]);
    expect(parsePincodes('')).toEqual([]);
  });

  it('keeps anything typed so the form can point at what is wrong', () => {
    expect(parsePincodes('302019, 12345, abcdef')).toEqual(['302019', '12345', 'abcdef']);
  });
});
