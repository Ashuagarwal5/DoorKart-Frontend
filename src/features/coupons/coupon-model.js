import { shopDayKey } from '@/utils/date';
import { MAX_PAISE, formatCurrency, paiseToRupeeInput, parseRupeesToPaise } from '@/utils/money';

export const STATUS = {
  ACTIVE: { label: 'Active', tone: 'success' },
  SCHEDULED: { label: 'Scheduled', tone: 'info' },
  USED_UP: { label: 'Used up', tone: 'warning' },
  ENDED: { label: 'Ended', tone: 'neutral' },
  OFF: { label: 'Off', tone: 'neutral' },
};

/** The filter cards above the list. */
export const GROUPS = {
  active: ['ACTIVE'],
  scheduled: ['SCHEDULED'],
  stopped: ['USED_UP', 'ENDED', 'OFF'],
};

/** The most one order can save, or null while the form is incomplete. */
export const largestDiscount = (coupon) => (coupon.type === 'AMOUNT' ? coupon.amountPaise : coupon.maxDiscountPaise);

/** "10% off, up to ₹100" or "₹50 off". */
export function describeDiscount(coupon) {
  return coupon.type === 'AMOUNT'
    ? `${formatCurrency(coupon.amountPaise)} off`
    : `${coupon.percent}% off, up to ${formatCurrency(coupon.maxDiscountPaise)}`;
}

/** Who can use it and on what, in a few words. */
export function describeRules(coupon) {
  return [
    coupon.minimumOrderPaise > 0 ? `Orders of ${formatCurrency(coupon.minimumOrderPaise)} or more` : 'Any order',
    coupon.firstOrderOnly ? 'first order only' : coupon.usesPerCustomer === 1 ? 'once per customer' : `${coupon.usesPerCustomer} times per customer`,
  ].join(', ');
}

/** What the form starts with: a new coupon, or the one being edited. Everything typed stays text until it is checked. */
export function toForm(coupon) {
  return {
    code: coupon?.code ?? '',
    type: coupon?.type ?? 'AMOUNT',
    amount: coupon?.amountPaise ? paiseToRupeeInput(coupon.amountPaise) : '',
    percent: coupon?.percent ? String(coupon.percent) : '',
    maxDiscount: coupon?.maxDiscountPaise ? paiseToRupeeInput(coupon.maxDiscountPaise) : '',
    minimumOrder: coupon?.minimumOrderPaise ? paiseToRupeeInput(coupon.minimumOrderPaise) : '',
    startsOn: coupon?.startsOn ?? shopDayKey(),
    endsOn: coupon?.endsOn ?? '',
    maxUses: coupon ? String(coupon.maxUses) : '',
    usesPerCustomer: coupon ? String(coupon.usesPerCustomer) : '1',
    firstOrderOnly: coupon?.firstOrderOnly ?? false,
    isPublic: coupon?.isPublic ?? true,
  };
}

const wholeNumber = (text) => (/^\d{1,9}$/.test(text.trim()) ? Number(text.trim()) : null);
const amountOf = (text) => {
  const paise = parseRupeesToPaise(text);
  return paise !== null && paise >= 100 && paise <= MAX_PAISE ? paise : null;
};

/**
 * Checks the form. `errors` is keyed by the backend's field names, so its own answers land on the same fields;
 * `input` is what to send, null while something is wrong.
 */
export function readForm(form) {
  const errors = {};
  const isAmount = form.type === 'AMOUNT';
  const code = form.code.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{2,19}$/.test(code)) errors.code = 'Use 3 to 20 letters, digits or dashes, without spaces.';

  const amountPaise = isAmount ? amountOf(form.amount) : null;
  if (isAmount && amountPaise === null) errors.amountPaise = 'Enter an amount in rupees, at least ₹1.';
  const percent = isAmount ? null : wholeNumber(form.percent);
  if (!isAmount && (percent === null || percent < 1 || percent > 90)) errors.percent = 'Enter a whole number from 1 to 90.';
  const maxDiscountPaise = isAmount ? null : amountOf(form.maxDiscount);
  if (!isAmount && maxDiscountPaise === null) errors.maxDiscountPaise = 'Enter the most one order can save, in rupees.';

  const minimumOrderPaise = form.minimumOrder.trim() === '' ? 0 : parseRupeesToPaise(form.minimumOrder);
  if (minimumOrderPaise === null || minimumOrderPaise > MAX_PAISE) errors.minimumOrderPaise = 'Enter an amount in rupees, or leave it blank.';

  if (!form.startsOn) errors.startsOn = 'Choose the first day.';
  if (!form.endsOn) errors.endsOn = 'Choose the last day.';
  else if (form.startsOn && form.endsOn < form.startsOn) errors.endsOn = 'The last day cannot be before the first day.';

  const maxUses = wholeNumber(form.maxUses);
  if (maxUses === null || maxUses < 1 || maxUses > 100_000) errors.maxUses = 'Enter a whole number from 1 to 1,00,000.';
  const usesPerCustomer = form.firstOrderOnly ? 1 : wholeNumber(form.usesPerCustomer);
  if (usesPerCustomer === null || usesPerCustomer < 1 || usesPerCustomer > 100) errors.usesPerCustomer = 'Enter a whole number from 1 to 100.';
  else if (maxUses !== null && usesPerCustomer > maxUses) errors.usesPerCustomer = 'Cannot be more than the total uses.';

  const input = {
    code, type: form.type, amountPaise, percent, maxDiscountPaise, minimumOrderPaise,
    startsOn: form.startsOn, endsOn: form.endsOn, maxUses, usesPerCustomer,
    firstOrderOnly: form.firstOrderOnly, isPublic: form.isPublic,
  };
  return { errors, input: Object.keys(errors).length === 0 ? input : null, draft: input };
}

/** Only what differs from the saved coupon. */
export const changesOf = (coupon, input) => Object.fromEntries(Object.entries(input).filter(([key, value]) => coupon[key] !== value));

/** What the shop is about to promise, from what is typed so far. Parts appear as they become clear. */
export function summarize({ draft }) {
  const discount = largestDiscount(draft);
  const isClear = discount !== null && (draft.type === 'AMOUNT' || draft.percent !== null);
  return {
    offer: isClear && draft.minimumOrderPaise !== null ? `${describeDiscount(draft)}. ${describeRules({ ...draft, usesPerCustomer: draft.usesPerCustomer ?? 1 })}.` : null,
    largestCostPaise: discount !== null && draft.maxUses ? discount * draft.maxUses : null,
    // A fixed amount can take off nearly all of a small order.
    isRisky: draft.type === 'AMOUNT' && discount !== null && draft.minimumOrderPaise !== null && draft.minimumOrderPaise <= discount,
  };
}
