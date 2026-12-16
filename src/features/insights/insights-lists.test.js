import { describe, expect, it } from 'vitest';

import { averageOrder, CUSTOMER_LISTS, leaders, listFor, PRODUCT_LISTS, withRanks } from '@/features/insights/insights-lists';

const product = (name, quantity, previousQuantity, returnedQuantity = 0) => ({ name, quantity, previousQuantity, returnedQuantity, salesPaise: quantity * 100 });
const products = [product('Pen', 5, 9), product('Toy', 3, 0, 1), product('Bag', 8, 7), product('Old', 0, 2)];
const names = (value, lists, rows) => listFor(lists, value).pick(rows).map((row) => row.name);

describe('insight lists', () => {
  it('orders products by what each list is about', () => {
    expect(names('best', PRODUCT_LISTS, products)).toEqual(['Bag', 'Pen', 'Toy']);
    expect(names('trending', PRODUCT_LISTS, products)).toEqual(['Toy', 'Bag']);
    expect(names('slowing', PRODUCT_LISTS, products)).toEqual(['Pen', 'Old']);
    expect(names('returned', PRODUCT_LISTS, products)).toEqual(['Toy']);
    expect(listFor(PRODUCT_LISTS, 'nonsense').value).toBe('best');
  });

  it('separates best, troubled and quiet customers', () => {
    const rows = [
      { name: 'A', spendPaise: 100, orders: 2, returns: 0, cancelled: 0, totalOrders: 2 },
      { name: 'B', spendPaise: 900, orders: 1, returns: 1, cancelled: 0, totalOrders: 4 },
      { name: 'C', spendPaise: 0, orders: 0, returns: 0, cancelled: 0, totalOrders: 3 },
    ];
    expect(names('best', CUSTOMER_LISTS, rows)).toEqual(['B', 'A']);
    expect(names('issues', CUSTOMER_LISTS, rows)).toEqual(['B']);
    expect(names('quiet', CUSTOMER_LISTS, rows)).toEqual(['C']);
  });

  it('averages only the orders that went through', () => {
    expect(averageOrder({ orders: 4, cancelled: 1, failed: 1, salesPaise: 1000 })).toBe(500);
    expect(averageOrder({ orders: 1, cancelled: 1, failed: 0, salesPaise: 0 })).toBeNull();
  });
});

describe('ties', () => {
  const rows = [9, 8, 8, 8, 8, 2].map((sold, index) => ({ name: String(index), sold }));
  const sold = (row) => row.sold;

  it('gives equals the same place', () => {
    expect(withRanks(rows, sold).map((row) => row.rank)).toEqual([1, 2, 2, 2, 2, 6]);
    expect(withRanks(rows, sold)[0].tied).toBe(false);
  });

  it('says how many equals did not fit', () => {
    expect(leaders(rows, sold)).toMatchObject({ moreTied: 2 });
    expect(leaders([], sold)).toEqual({ shown: [], moreTied: 0 });
  });
});
