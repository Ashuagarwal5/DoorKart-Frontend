import { describe, expect, it } from 'vitest';

import { compareWithYesterday, dayLabels, niceMax, PERIODS, periodFigure } from '@/features/dashboard/dashboard-math';

describe('niceMax', () => {
  it('rounds up to a clean gridline value', () => {
    expect(niceMax(0)).toBe(4);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(13)).toBe(20);
    expect(niceMax(42800)).toBe(50000);
    expect(niceMax(100000)).toBe(100000);
  });
});

describe('compareWithYesterday', () => {
  it('says which way and by how much', () => {
    expect(compareWithYesterday(5, 2)).toEqual({ direction: 'up', text: '3 more than yesterday' });
    expect(compareWithYesterday(1, 4)).toEqual({ direction: 'down', text: '3 less than yesterday' });
    expect(compareWithYesterday(2, 2).direction).toBe('same');
  });
});

describe('dayLabels', () => {
  it('keeps the shop day as written', () => {
    expect(dayLabels('2026-10-05').short).toBe('5 Oct');
    expect(dayLabels('2026-10-05').weekday).toBe('Mon');
  });
});

describe('periodFigure', () => {
  const days = Array.from({ length: 30 }, (_, index) => ({ orders: index < 16 ? 0 : index < 23 ? 1 : 2 }));
  const [today, week, month] = PERIODS;

  it('totals each period and compares it with the one before', () => {
    expect(periodFigure(days, 'orders', today)).toMatchObject({ value: 2, change: { direction: 'same', text: 'Same as yesterday' } });
    expect(periodFigure(days, 'orders', week)).toMatchObject({ value: 14, change: { direction: 'up', text: '7 more than the 7 days before' } });
    expect(periodFigure(days, 'orders', month)).toMatchObject({ value: 21, change: { text: '1 a day on average' } });
    expect(periodFigure(days, 'orders', month).trend).toHaveLength(30);
  });
});
