import { describe, expect, it } from 'vitest';

import { explainFailure, initialValues, parseCmToMm, pricingSummary, suggestSku, toCreateInput, toUpdateInput, validate, validateSale } from '@/features/products/product-form-model';
import { ApiError } from '@/services/api/api-error';
import { toLocalInput } from '@/utils/sale';

const filled = (overrides = {}) => ({
  ...initialValues(),
  name: 'Wooden Blocks',
  description: 'Thirty-two blocks.',
  categoryId: 'cat-1',
  sku: 'WB-001',
  mrp: '1299',
  sellingPrice: '899',
  ...overrides,
});

describe('pricingSummary', () => {
  it('works out discount, embedded GST and margin in whole paise', () => {
    const summary = pricingSummary(filled({ costPrice: '420', gstRate: '12' }));
    expect(summary.discountPercent).toBe(31);
    // 89900 × 12 / 112 = 9632.14…
    expect(summary.gstPaise).toBe(9632);
    expect(summary.profitPaise).toBe(47900);
    expect(summary.profitAfterGstPaise).toBe(47900 - 9632);
    expect(summary.marginPercent).toBeCloseTo(53.28, 1);
  });

  it('has no margin without a cost price', () => {
    expect(pricingSummary(filled()).marginPercent).toBeNull();
  });
});

describe('parseCmToMm', () => {
  it('turns centimetres into whole millimetres', () => {
    expect(parseCmToMm('22')).toBe(220);
    expect(parseCmToMm('22.5')).toBe(225);
    expect(parseCmToMm('')).toBeNull();
    expect(parseCmToMm('22.55')).toBeUndefined();
    expect(parseCmToMm('abc')).toBeUndefined();
  });
});

describe('validate', () => {
  it('accepts a complete product with the optional details left blank', () => {
    expect(validate(filled(), 'create')).toEqual({});
  });

  it('flags malformed optional details', () => {
    const errors = validate(filled({ costPrice: '4.205', hsnCode: '12345', weight: '0', length: '1.25' }), 'create');
    expect(Object.keys(errors).sort()).toEqual(['hsnCode', 'lengthMm', 'procurementCostPaise', 'weightGrams']);
  });
});

describe('toCreateInput', () => {
  it('sends paise, millimetres and nulls for blanks', () => {
    const input = toCreateInput(filled({ costPrice: '420', gstRate: '12', hsnCode: '9503', weight: '420', length: '22.5', allowBackorder: true }));
    expect(input).toMatchObject({
      mrpPaise: 129900,
      sellingPricePaise: 89900,
      procurementCostPaise: 42000,
      gstRatePercent: 12,
      hsnCode: '9503',
      weightGrams: 420,
      lengthMm: 225,
      widthMm: null,
      allowBackorder: true,
    });
  });

  it('makes a new product returnable unless switched off', () => {
    expect(toCreateInput(filled()).isReturnable).toBe(true);
    expect(toCreateInput(filled({ isReturnable: false })).isReturnable).toBe(false);
  });

  it('starts the minimum order quantity at 1 and sends it as a number', () => {
    expect(initialValues().minOrderQuantity).toBe('1');
    expect(toCreateInput(filled()).minOrderQuantity).toBe(1);
    expect(toCreateInput(filled({ minOrderQuantity: '3' })).minOrderQuantity).toBe(3);
  });

  it('accepts a minimum from 1 to 100 and refuses anything that could never be ordered', () => {
    for (const ok of ['1', '3', '100']) expect(validate(filled({ minOrderQuantity: ok }), 'create').minOrderQuantity).toBeUndefined();
    for (const bad of ['0', '101', '2.5', '-1', '', 'abc']) expect(validate(filled({ minOrderQuantity: bad }), 'create').minOrderQuantity).toMatch(/1 to 100/);
    expect(validate(filled({ kind: 'COMBO', minOrderQuantity: '0' }), 'create').minOrderQuantity).toMatch(/1 to 100/);
  });

  it('sends the delivery charge, return days and open-box settings, with the area charge and shop default when untouched', () => {
    expect(toCreateInput(filled())).toMatchObject({ deliveryChargeMode: 'DEFAULT', deliveryChargePaise: null, returnWindowDays: null, openBoxDelivery: false });
    expect(toCreateInput(filled({ deliveryChargeMode: 'CUSTOM', deliveryCharge: '60' }))).toMatchObject({ deliveryChargeMode: 'CUSTOM', deliveryChargePaise: 6000 });
    // An amount typed before switching away from Custom is not sent.
    expect(toCreateInput(filled({ deliveryChargeMode: 'FREE', deliveryCharge: '60' })).deliveryChargePaise).toBeNull();
    expect(toCreateInput(filled({ returnWindowDays: '3', openBoxDelivery: true }))).toMatchObject({ returnWindowDays: 3, openBoxDelivery: true });
  });

  it('promises no replacement unless switched on, with the shop default when no days are typed', () => {
    expect(toCreateInput(filled())).toMatchObject({ isReplaceable: false, replacementWindowDays: null });
    expect(toCreateInput(filled({ isReplaceable: true, replacementWindowDays: '10' }))).toMatchObject({ isReplaceable: true, replacementWindowDays: 10 });
    for (const bad of ['0', '61', '2.5']) expect(validate(filled({ replacementWindowDays: bad }), 'create').replacementWindowDays).toBeDefined();
    for (const ok of ['', '1', '60']) expect(validate(filled({ replacementWindowDays: ok }), 'create').replacementWindowDays).toBeUndefined();
  });

  it('asks for a custom charge of at least Rs 1 and return days from 1 to 60', () => {
    for (const bad of ['', '0.50', 'abc']) expect(validate(filled({ deliveryChargeMode: 'CUSTOM', deliveryCharge: bad }), 'create').deliveryChargePaise).toBeDefined();
    expect(validate(filled({ deliveryChargeMode: 'CUSTOM', deliveryCharge: '1' }), 'create').deliveryChargePaise).toBeUndefined();
    for (const bad of ['0', '61', '2.5']) expect(validate(filled({ returnWindowDays: bad }), 'create').returnWindowDays).toBeDefined();
    for (const ok of ['', '1', '60']) expect(validate(filled({ returnWindowDays: ok }), 'create').returnWindowDays).toBeUndefined();
  });

  it('never asks a combo to take backorders', () => {
    expect(toCreateInput(filled({ kind: 'COMBO', allowBackorder: true })).allowBackorder).toBe(false);
  });
});

describe('toUpdateInput', () => {
  const product = {
    kind: 'STANDARD', comboComponents: [], name: 'Wooden Blocks', slug: 'wooden-blocks', description: 'Thirty-two blocks.',
    categoryId: 'cat-1', brand: null, sku: 'WB-001', mrpPaise: 129900, sellingPricePaise: 89900, procurementCostPaise: null,
    gstRatePercent: 12, hsnCode: null, lowStockThreshold: 5, allowBackorder: false, weightGrams: null, lengthMm: 220,
    widthMm: null, heightMm: null, isFeatured: false, isNew: false, isActive: true, images: [],
  };

  it('sends nothing when nothing changed', () => {
    expect(toUpdateInput(initialValues(product), product)).toEqual({});
  });

  it('sends nothing for fields an older server did not return', () => {
    const olderProduct = Object.fromEntries(Object.entries(product).filter(([key]) => !['brand', 'allowBackorder', 'gstRatePercent'].includes(key)));
    expect(toUpdateInput({ ...initialValues(olderProduct), sellingPrice: '799' }, olderProduct)).toEqual({ sellingPricePaise: 79900 });
  });

  it('sends the replacement promise only when it was changed', () => {
    const replaceable = { ...product, isReplaceable: true, replacementWindowDays: 10 };
    expect(toUpdateInput(initialValues(replaceable), replaceable)).toEqual({});
    expect(toUpdateInput({ ...initialValues(product), isReplaceable: true, replacementWindowDays: '3' }, product)).toEqual({ isReplaceable: true, replacementWindowDays: 3 });
  });

  it('sends the Returnable switch only when it was changed', () => {
    expect(toUpdateInput({ ...initialValues(product), isReturnable: false }, product)).toEqual({ isReturnable: false });
    const notReturnable = { ...product, isReturnable: false };
    expect(toUpdateInput(initialValues(notReturnable), notReturnable)).toEqual({});
    expect(toUpdateInput({ ...initialValues(notReturnable), isReturnable: true }, notReturnable)).toEqual({ isReturnable: true });
  });

  it('sends the minimum order quantity only when it was changed, also for a product saved before it existed', () => {
    expect(toUpdateInput({ ...initialValues(product), minOrderQuantity: '3' }, product)).toEqual({ minOrderQuantity: 3 });
    const withMinimum = { ...product, minOrderQuantity: 3 };
    expect(toUpdateInput(initialValues(withMinimum), withMinimum)).toEqual({});
    expect(toUpdateInput({ ...initialValues(withMinimum), minOrderQuantity: '1' }, withMinimum)).toEqual({ minOrderQuantity: 1 });
  });

  it('sends delivery and return changes only when made, and clears the custom amount when the mode changes', () => {
    const custom = { ...product, deliveryChargeMode: 'CUSTOM', deliveryChargePaise: 6000, returnWindowDays: 3 };
    expect(toUpdateInput(initialValues(custom), custom)).toEqual({});
    expect(toUpdateInput({ ...initialValues(custom), deliveryChargeMode: 'FREE' }, custom)).toEqual({ deliveryChargeMode: 'FREE', deliveryChargePaise: null });
    expect(toUpdateInput({ ...initialValues(custom), deliveryCharge: '80' }, custom)).toEqual({ deliveryChargePaise: 8000 });
    expect(toUpdateInput({ ...initialValues(custom), returnWindowDays: '' }, custom)).toEqual({ returnWindowDays: null });
  });

  it('sends only the changed fields, including cleared ones', () => {
    const values = { ...initialValues(product), gstRate: '', costPrice: '400', length: '22.5' };
    expect(toUpdateInput(values, product)).toEqual({ gstRatePercent: null, procurementCostPaise: 40000, lengthMm: 225 });
  });
});

describe('suggestSku', () => {
  it('builds an allowed SKU from the category and name', () => {
    expect(suggestSku('Wooden Toys for Kids!', 'Toys')).toMatch(/^TOY-WOODEN-TOYS-\d{4}$/);
    expect(suggestSku('', undefined)).toMatch(/^ITEM-\d{4}$/);
  });
});

describe('explainFailure', () => {
  it('explains a refusal from a backend that does not know the new fields', () => {
    const error = new ApiError('VALIDATION_ERROR', 'Invalid request', { details: [{ field: '', message: 'Unrecognized keys: "brand", "allowBackorder"' }] });
    const failure = explainFailure(error);
    expect(failure.fields).toEqual({});
    expect(failure.message).toMatch(/older than this admin panel.*Brand, Out-of-stock behaviour.*migrations/);
  });
});

describe('validateSale', () => {
  const pricing = { selling: 15900 };
  const later = (hours) => toLocalInput(new Date(Date.now() + hours * 3600000));
  const base = () => ({ saleOn: true, salePrice: '129', saleStart: later(0), saleEnd: later(24) });

  it('has nothing to say when the sale is off or fine', () => {
    expect(validateSale({ ...base(), saleOn: false, salePrice: '' }, pricing)).toEqual({});
    expect(validateSale(base(), pricing)).toEqual({});
  });

  it('asks for every missing field', () => {
    const errors = validateSale({ saleOn: true, salePrice: '', saleStart: '', saleEnd: '' }, pricing);
    expect(Object.keys(errors).sort()).toEqual(['salePricePaise', 'saleEndsAt', 'saleStartsAt'].sort());
  });

  it('refuses a price that is not below the selling price', () => {
    expect(validateSale({ ...base(), salePrice: '159' }, pricing).salePricePaise).toMatch(/lower/);
    expect(validateSale({ ...base(), salePrice: '0' }, pricing).salePricePaise).toMatch(/above/);
  });

  it('refuses an end in the past, before the start, too short or too long', () => {
    expect(validateSale({ ...base(), saleStart: later(-48), saleEnd: later(-24) }, pricing).saleEndsAt).toMatch(/future/);
    expect(validateSale({ ...base(), saleStart: later(10), saleEnd: later(5) }, pricing).saleEndsAt).toMatch(/after it starts/);
    expect(validateSale({ ...base(), saleStart: later(1), saleEnd: toLocalInput(new Date(Date.now() + 3720000)) }, pricing).saleEndsAt).toMatch(/5 minutes/);
    expect(validateSale({ ...base(), saleEnd: later(24 * 400) }, pricing).saleEndsAt).toMatch(/366/);
  });
});
