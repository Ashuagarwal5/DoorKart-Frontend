import { describe, expect, it } from 'vitest';

import { buildTimeline, currentEntry, formatDuration, statusLabel } from './order-timeline';

const at = (time) => `2026-10-12T${time}:00Z`;
const placed = { status: 'PLACED', createdAt: at('10:00'), changedBy: null };
const admin = { name: 'Ashu' };

describe('order timeline', () => {
  it('tells a rejection apart from the other cancellations', () => {
    const cancelled = (history) => statusLabel({ orderStatus: 'CANCELLED', statusHistory: history });
    expect(cancelled([placed, { status: 'CANCELLED', createdAt: at('10:05'), changedBy: admin }])).toBe('Rejected');
    expect(cancelled([placed, { status: 'CANCELLED', createdAt: at('10:05'), byCustomer: true }])).toBe('Cancelled by customer');
    expect(cancelled([placed, { status: 'CONFIRMED', createdAt: at('10:05'), byCustomer: false }, { status: 'CANCELLED', createdAt: at('10:09'), byCustomer: false }])).toBe('Cancelled by admin');
  });

  it('names an automatic cancellation, from the order page and from the list, and never as the customer', () => {
    const fromPage = { status: 'CANCELLED', createdAt: at('10:05'), changedBy: null, automatic: true, note: 'Cancelled automatically' };
    const fromList = { status: 'CANCELLED', createdAt: at('10:05'), byCustomer: false, automatic: true };
    for (const entry of [fromPage, fromList]) {
      expect(statusLabel({ orderStatus: 'CANCELLED', statusHistory: [placed, entry] })).toBe('Cancelled automatically');
    }
    expect(buildTimeline({ statusHistory: [placed, fromPage] }).at(-1)).toMatchObject({ title: 'Cancelled automatically', by: 'Automatic' });
  });

  it('uses the latest time when a status repeats, and names the repeat', () => {
    const history = ['PLACED', 'CONFIRMED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERY_FAILED', 'OUT_FOR_DELIVERY'].map((status, index) => ({ status, createdAt: at(`1${index}:00`), changedBy: admin }));
    const order = { orderStatus: 'OUT_FOR_DELIVERY', statusHistory: history };
    expect(currentEntry(order).createdAt).toBe(at('15:00'));
    expect(buildTimeline(order).map((event) => event.title).at(-1)).toBe('Sent out again');
  });

  it('puts cash events among the status changes with the time between them', () => {
    const events = buildTimeline({
      statusHistory: [placed, { status: 'DELIVERED', createdAt: at('12:30'), changedBy: admin }],
      paymentHistory: [{ toStatus: 'COLLECTED', createdAt: at('12:35'), changedBy: admin }],
    });
    expect(events.map((event) => [event.title, event.after])).toEqual([['Placed', ''], ['Delivered', '2 h 30 min'], ['Cash collected', '5 min']]);
  });

  it('formats long and short gaps', () => {
    expect(formatDuration(at('10:00'), at('10:00'))).toBe('under a minute');
    expect(formatDuration('2026-10-12T10:00:00Z', '2026-10-14T14:00:00Z')).toBe('2 days 4 h');
  });
});
