/** Which rows each chip on the Insights page shows, and in what order. Pure, so it is tested. */

const by = (...keys) => (a, b) => {
  for (const key of keys) {
    const difference = key(b) - key(a);
    if (difference !== 0) return difference;
  }
  return a.name.localeCompare(b.name);
};

export const change = (product) => product.quantity - product.previousQuantity;

/**
 * Numbers a sorted list so that equals share a place: two on 8 sold are both #1 and the next is
 * #3. Without this, one of two equally good products would look like the only winner.
 */
export function withRanks(rows, metric) {
  let rank = 0;
  return rows.map((row, index) => {
    if (index === 0 || metric(row) !== metric(rows[index - 1])) rank = index + 1;
    return { ...row, rank, tied: rows.filter((other) => metric(other) === metric(row)).length > 1 };
  });
}

/** The first few places of a ranked list, and how many equals of the last one did not fit. */
export function leaders(rows, metric, limit = 3) {
  const ranked = withRanks(rows, metric);
  const shown = ranked.slice(0, limit);
  const last = shown[shown.length - 1];
  return { shown, moreTied: last ? ranked.slice(limit).filter((row) => row.rank === last.rank).length : 0 };
}

export const PRODUCT_LISTS = [
  { value: 'best', label: 'Best sellers', metric: (row) => row.quantity, hint: 'Most sold in this period', pick: (rows) => rows.filter((row) => row.quantity > 0).sort(by((row) => row.quantity, (row) => row.salesPaise)) },
  { value: 'trending', label: 'Trending up', metric: change, hint: 'Sold more than in the period before', pick: (rows) => rows.filter((row) => change(row) > 0).sort(by(change, (row) => row.quantity)) },
  { value: 'slowing', label: 'Slowing down', metric: (row) => -change(row), hint: 'Sold less than in the period before', pick: (rows) => rows.filter((row) => change(row) < 0).sort(by((row) => -change(row))) },
  { value: 'returned', label: 'Most returned', metric: (row) => row.returnedQuantity, hint: 'Items with a return or refund', pick: (rows) => rows.filter((row) => row.returnedQuantity > 0).sort(by((row) => row.returnedQuantity)) },
  { value: 'unsold', label: 'Not selling', hint: 'In stock, but nothing sold in this period' },
];

export const CUSTOMER_LISTS = [
  { value: 'best', label: 'Best customers', metric: (row) => row.spendPaise, hint: 'Most money from delivered orders', pick: (rows) => rows.filter((row) => row.spendPaise > 0).sort(by((row) => row.spendPaise, (row) => row.delivered)) },
  { value: 'repeat', label: 'Repeat buyers', metric: (row) => row.orders, hint: 'Ordered 2 or more times in this period', pick: (rows) => rows.filter((row) => row.orders >= 2).sort(by((row) => row.orders, (row) => row.spendPaise)) },
  { value: 'reliable', label: 'Reliable', metric: (row) => row.spendPaise, hint: 'At least 2 delivered orders ever, with no returns and no cancellations by them', pick: (rows) => rows.filter((row) => row.reliable).sort(by((row) => row.spendPaise, (row) => row.totalOrders)) },
  { value: 'issues', label: 'Returns & cancellations', metric: (row) => row.returns + row.cancelled, hint: 'Returned or cancelled something in this period', pick: (rows) => rows.filter((row) => row.returns + row.cancelled > 0).sort(by((row) => row.returns + row.cancelled, (row) => row.orders)) },
  { value: 'quiet', label: 'No orders lately', hint: 'Ordered before, but not in this period', pick: (rows) => rows.filter((row) => row.orders === 0).sort(by((row) => row.totalOrders)) },
];

/** What an order that went through is worth on average in one place. */
export const averageOrder = (place) => {
  const sales = place.orders - place.cancelled - place.failed;
  return sales > 0 ? Math.round(place.salesPaise / sales) : null;
};

export const listFor = (lists, value) => lists.find((list) => list.value === value) ?? lists[0];
