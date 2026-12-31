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

/** How the two items change hands. */
export const REPLACEMENT_MODE = {
  SWAP: { label: 'Swap at the door', help: 'One visit: the faulty item is collected and the good one handed over.' },
  PICKUP_FIRST: { label: 'Faulty item first', help: 'The faulty item is collected and checked at the shop. The good one goes out after that.' },
};

const isWithCustomer = (row) => row.goodsStage === 'WAITING' || row.goodsStage === 'PICKUP_SCHEDULED';
/** The faulty item is still to be collected when the replacement is delivered. */
export const awaitsSwap = (row) => row.replacement?.mode === 'SWAP' && isWithCustomer(row);

/**
 * What a super admin may take back on this case, as the server names it, or null: a swap or a collection until the
 * faulty item is checked, and the delivery of a replacement.
 */
export function undoableStep(row) {
  if (row.kind !== 'REPLACEMENT' || !['APPROVED', 'COMPLETED'].includes(row.status)) return null;
  const delivered = row.replacement.order?.orderStatus === 'DELIVERED';
  const handedOver = (row.events ?? []).findLast((event) => ['SWAP_COMPLETED', 'REPLACEMENT_DELIVERED'].includes(event.action))?.action;
  if (delivered && handedOver !== 'SWAP_COMPLETED') return 'REPLACEMENT_DELIVERED';
  if (row.receivedAt) return null;
  if (delivered) return 'SWAP_COMPLETED';
  return row.replacement.mode === 'SWAP' && row.goodsStage === 'PICKED_UP' ? 'OLD_ITEM_COLLECTED' : null;
}

/** The step a replacement is waiting for (`main`, or none when it moves on in its own order), and the other allowed ones. */
export function replacementOptions(row, { isSuperAdmin = false } = {}) {
  if (row.status === 'REQUESTED') return { main: 'APPROVE_REPLACEMENT', others: ['CONVERT_TO_REFUND', 'REJECT'] };
  const undo = isSuperAdmin && undoableStep(row) ? ['UNDO_SWAP'] : [];
  if (row.status !== 'APPROVED') return { main: null, others: undo };
  const { order, refundOfferedAt } = row.replacement;
  const canStop = atTheShop(row);
  const stock = !canStop ? [] : order?.awaitingStock ? ['RESERVE_STOCK'] : order?.orderStatus === 'PACKED' ? [] : ['WAIT_FOR_STOCK'];
  const refund = !canStop ? [] : refundOfferedAt ? ['CONVERT_TO_REFUND'] : ['OFFER_REFUND', 'CONVERT_TO_REFUND'];
  // A swap has no pickup of its own, but the customer may still bring the item in.
  const goods = awaitsSwap(row) ? ['BROUGHT_IN'] : {
    WAITING: ['SCHEDULE_PICKUP', 'PICK_UP', 'BROUGHT_IN'],
    PICKUP_SCHEDULED: ['PICK_UP', 'PICKUP_FAILED', 'SCHEDULE_PICKUP', 'BROUGHT_IN'],
    PICKED_UP: ['RECEIVE'],
  }[row.goodsStage] ?? [];
  const stop = !canStop ? [] : ['PICKED_UP', 'RECEIVED'].includes(row.goodsStage) ? ['CLOSE_WITHOUT_REPLACEMENT'] : ['REJECT'];
  // Stock that has arrived is held first, before somebody else buys it.
  const steps = [...(order?.stockReady ? [...stock, ...goods] : [...goods, ...stock]), ...refund, ...stop, ...undo];
  const nextGoods = awaitsSwap(row) ? undefined : goods[0];
  const main = order?.stockReady ? 'RESERVE_STOCK' : (nextGoods ?? (order?.awaitingStock ? 'RESERVE_STOCK' : null));
  return { main, others: steps.filter((step) => step !== main) };
}

/** While nothing is to be done on the case itself: what happens now. The replacement order's number follows. */
export function replacementInOrder(row) {
  const { order } = row.replacement;
  if (row.status !== 'APPROVED') return 'Replaced with order';
  if (order?.goodsNeedChecking) return 'The customer refused the new item. Check it first, on order';
  const isOut = order?.orderStatus === 'OUT_FOR_DELIVERY';
  if (awaitsSwap(row)) return isOut ? 'On its way, to be swapped at the door: order' : 'Pack and send it. The faulty item is collected in the same visit. Order';
  return isOut ? 'The faulty item is checked. On its way: order' : 'The faulty item is checked. Now pack and deliver order';
}

/** The same, in a few words, for the list of cases. Pickups read the same as for any return. */
export function replacementNextStep(row) {
  const order = row.replacement?.order;
  if (row.status === 'REQUESTED') return { text: 'Review it, then replace, refund or reject', urgent: true };
  if (row.status === 'REJECTED') return { text: 'Closed without a replacement', urgent: false };
  if (row.status !== 'APPROVED') return null;
  if (order?.stockReady) return { text: 'Stock has arrived: keep it aside for this replacement', urgent: true };
  if (isWithCustomer(row) && !awaitsSwap(row)) return null;
  if (row.goodsStage === 'PICKED_UP') return { text: 'Check the faulty item', urgent: true };
  if (order?.goodsNeedChecking) return { text: `Check the refused goods of ${order.orderNumber}`, urgent: true };
  if (order?.awaitingStock) return { text: 'Get the item in stock, or offer a refund', urgent: true };
  if (order?.orderStatus === 'OUT_FOR_DELIVERY') return { text: awaitsSwap(row) ? 'On its way: swapped at the door' : 'The replacement is on its way', urgent: false };
  if (order?.orderStatus === 'DELIVERED') return { text: 'Finishing up', urgent: false };
  return { text: order?.orderStatus === 'CONFIRMED' ? 'Pack and send the replacement' : 'Send the replacement', urgent: true };
}
