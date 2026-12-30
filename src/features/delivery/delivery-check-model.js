/** What the check at the door asks for next. The server decides everything again; this only picks what to show. */

/** The state to show now: a code that ran out while the screen was open counts as expired. */
export function codeState(verification, now) {
  if (!verification) return null;
  if (verification.state === 'SENT' && verification.expiresAt && new Date(verification.expiresAt).getTime() <= now) return 'EXPIRED';
  return verification.state;
}

/** Seconds until the same code can be sent again; 0 when it can be sent now. */
export function resendWait(verification, now) {
  if (!verification?.resendAt) return 0;
  return Math.max(0, Math.ceil((new Date(verification.resendAt).getTime() - now) / 1000));
}

/** The six digits from what was typed or pasted ("123 456" is fine). */
export const codeDigits = (text) => text.replace(/\D/g, '').slice(0, 6);

/** The reasons staff may give for confirming by phone, for this order. */
export function assistReasons(verification, history = []) {
  if (!verification) return [];
  // Without an account no code can ever be sent, so that is the reason.
  if (!verification.canSend) return ['NO_ACCOUNT'];
  const codeWasSent = verification.state !== 'NOT_SENT' || history.some((entry) => entry.method === 'CODE');
  return codeWasSent ? ['CODE_NOT_USABLE', 'NO_INTERNET'] : ['NO_INTERNET'];
}

/**
 * Turns the "damaged" boxes of the goods check into what the server wants, or says what is wrong.
 * `damaged` maps a product id to what was typed; an empty box means none are damaged.
 */
export function goodsCheckInput(goods, damaged, decision) {
  const items = [];
  for (const item of goods) {
    const typed = (damaged[item.productId] ?? '').trim();
    const writeOff = typed === '' ? 0 : Number(typed);
    if (!/^\d*$/.test(typed) || writeOff > item.quantity) {
      return { problem: `${item.name}: enter how many are damaged, from 0 to ${item.quantity}.` };
    }
    if (decision === 'KEEP' && writeOff > item.spareQuantity) {
      return { problem: `${item.name}: only ${item.spareQuantity} other in stock to replace ${writeOff} damaged. Add stock first, or choose the other option.` };
    }
    items.push({ productId: item.productId, backToStock: item.quantity - writeOff, writeOff });
  }
  return { items };
}
