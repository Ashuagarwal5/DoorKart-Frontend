/** What a replacement needs next. The server decides everything again; this only picks what to show. */

/** What can be wrong with an item, as staff record it. */
export const FAULT_REASON_LABEL = {
  DAMAGED: 'Damaged or broken',
  DEFECTIVE: 'Not working',
  WRONG_ITEM: 'Wrong item sent',
  MISSING_PARTS: 'Parts missing',
  OTHER: 'Something else',
};

/** The replacement is still at the shop, or back there, so it can be stopped or changed. */
export function atTheShop(row) {
  const order = row.replacement?.order;
  return !order || (['CONFIRMED', 'PACKED', 'DELIVERY_FAILED'].includes(order.orderStatus) && !order.goodsNeedChecking);
}

/** The step a replacement is waiting for (`main`, or none when it moves on in its own order), and the other allowed ones. */
export function replacementOptions(row) {
  if (row.status === 'REQUESTED') return { main: 'APPROVE_REPLACEMENT', others: ['CONVERT_TO_REFUND', 'REJECT'] };
  const { order, refundOfferedAt } = row.replacement;
  const canStop = atTheShop(row);
  const stock = !canStop ? [] : order?.awaitingStock ? ['RESERVE_STOCK'] : order?.orderStatus === 'PACKED' ? [] : ['WAIT_FOR_STOCK'];
  const refund = !canStop ? [] : refundOfferedAt ? ['CONVERT_TO_REFUND'] : ['OFFER_REFUND', 'CONVERT_TO_REFUND'];
  const goods = {
    WAITING: ['SCHEDULE_PICKUP', 'PICK_UP', 'BROUGHT_IN'],
    PICKUP_SCHEDULED: ['PICK_UP', 'PICKUP_FAILED', 'SCHEDULE_PICKUP', 'BROUGHT_IN'],
    PICKED_UP: ['RECEIVE'],
  }[row.goodsStage] ?? [];
  const stop = !canStop ? [] : ['PICKED_UP', 'RECEIVED'].includes(row.goodsStage) ? ['CLOSE_WITHOUT_REPLACEMENT'] : ['REJECT'];
  // Stock that has arrived is held first, before somebody else buys it.
  const steps = order?.stockReady ? [...stock, ...goods, ...refund, ...stop] : [...goods, ...stock, ...refund, ...stop];
  const main = order?.stockReady ? 'RESERVE_STOCK' : (goods[0] ?? (order?.awaitingStock ? 'RESERVE_STOCK' : null));
  return { main, others: steps.filter((step) => step !== main) };
}

/** The same, in a few words, for the list of cases. Pickups read the same as for any return. */
export function replacementNextStep(row) {
  const order = row.replacement?.order;
  if (row.status === 'REQUESTED') return { text: 'Review it, then replace, refund or reject', urgent: true };
  if (row.status === 'REJECTED') return { text: 'Closed without a replacement', urgent: false };
  if (row.status !== 'APPROVED') return null;
  if (order?.stockReady) return { text: 'Stock has arrived: keep it aside for this replacement', urgent: true };
  if (row.goodsStage === 'WAITING' || row.goodsStage === 'PICKUP_SCHEDULED') return null;
  if (row.goodsStage === 'PICKED_UP') return { text: 'Check the faulty item', urgent: true };
  if (order?.goodsNeedChecking) return { text: `Check the refused goods of ${order.orderNumber}`, urgent: true };
  if (order?.awaitingStock) return { text: 'Get the item in stock, or offer a refund', urgent: true };
  if (order?.orderStatus === 'OUT_FOR_DELIVERY') return { text: 'The replacement is on its way', urgent: false };
  if (order?.orderStatus === 'DELIVERED') return { text: 'Finishing up', urgent: false };
  return { text: order?.orderStatus === 'CONFIRMED' ? 'Pack and send the replacement' : 'Send the replacement', urgent: true };
}
