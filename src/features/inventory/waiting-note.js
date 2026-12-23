/** "1 customer" / "4 customers". */
export const customers = (count) => `${count} customer${count === 1 ? '' : 's'}`;

/**
 * What a stock change means for the customers waiting for this product, or null when nobody waits.
 * The backend tells them once it can be ordered for five minutes in a row, so a typing mistake can still be corrected.
 */
export function waitingNote(product, delta) {
  const waiting = product.waitingCount ?? 0;
  if (waiting === 0) return null;
  const who = `${customers(waiting)} asked to be told when this is back.`;
  const minimum = product.minOrderQuantity ?? 1;
  const orderable = (available) => product.allowBackorder || available >= minimum;
  if (!product.isActive) return `${who} They are told once the product is visible in the shop again.`;
  if (orderable(product.availableQuantity + (delta ?? 0))) {
    return orderable(product.availableQuantity)
      ? `${who} It can be ordered now, so the message goes out within a few minutes.`
      : `${who} The message goes out about 5 minutes after you save.`;
  }
  return minimum > 1 ? `${who} They are told once at least ${minimum} are available, the smallest order.` : who;
}
