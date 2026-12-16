import { describe, expect, it } from 'vitest';

import { describeLength, formatRemaining, parseLocalInput, saleState, toLocalInput } from '@/utils/sale';

describe('sale helpers', () => {
  it('round-trips local date text', () => {
    const date = new Date(2026, 11, 15, 9, 5);
    expect(toLocalInput(date)).toBe('2026-12-15T09:05');
    expect(parseLocalInput('2026-12-15T09:05')?.getTime()).toBe(date.getTime());
  });

  it('rejects blank and malformed text', () => {
    expect(parseLocalInput('')).toBeNull();
    expect(parseLocalInput('15/12/2026')).toBeNull();
    expect(toLocalInput(null)).toBe('');
  });

  it('shows the two biggest units of time left', () => {
    expect(formatRemaining(2 * 86400000 + 4 * 3600000 + 5000)).toBe('2d 04h');
    expect(formatRemaining(7 * 3600000 + 59 * 60000)).toBe('07h 59m');
    expect(formatRemaining(12 * 60000 + 5000)).toBe('12m 05s');
    expect(formatRemaining(-5)).toBe('00m 00s');
  });

  it('describes how long a sale runs', () => {
    expect(describeLength(8 * 3600000)).toBe('8 hours');
    expect(describeLength(24 * 3600000)).toBe('1 day');
    expect(describeLength(28 * 3600000)).toBe('1 day 4 hours');
  });

  it('tells scheduled from active from ended', () => {
    const start = new Date('2026-12-01T00:00:00Z');
    const end = new Date('2026-12-02T00:00:00Z');
    expect(saleState(start, end, new Date('2026-11-30T00:00:00Z'))).toBe('scheduled');
    expect(saleState(start, end, new Date('2026-12-01T12:00:00Z'))).toBe('active');
    expect(saleState(start, end, new Date('2026-12-02T00:00:00Z'))).toBe('ended');
  });
});
