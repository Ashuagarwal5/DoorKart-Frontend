'use client';

import Link from 'next/link';
import { useId, useState } from 'react';

import {
  isSharp, isSquare, MAX_MEDIA, MAX_VIDEOS, MediaAddressField, MediaDropzone, MediaGallery, MediaUploadNotes,
} from '@/components/products/media-manager';
import { Button } from '@/components/ui/button';
import { FieldShell, SelectField, TextField, controlClass } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { toast } from '@/components/ui/toast';
import { orderCategories } from '@/features/categories/category-tree';
import { fetchProducts } from '@/services/api/admin-api';
import { getErrorMessage } from '@/services/api/api-error';
import { cn } from '@/utils/cn';
import { formatCurrency, paiseToRupeeInput } from '@/utils/money';
import { ComboEditor } from './combo-editor';
import { SaleBlock } from './sale-block';
import { FormSection, ListToolbar, MoneyField, PercentInput, Switch, ToggleCard, UnitField } from './product-form-parts';
import { GST_RATES, MAX_MIN_ORDER_QUANTITY, MAX_UNITS, NAME_LIMIT, suggestSku } from './product-form-model';

const DESCRIPTION_LIMIT = 5000;
const DELIVERY_MODES = [
  { value: 'DEFAULT', label: 'Area charge', help: 'Uses the delivery charge of the customer\'s delivery area, free above its free-delivery amount.' },
  { value: 'FREE', label: 'Free delivery', help: 'Adds no delivery charge. An order of only free items delivers free.' },
  { value: 'CUSTOM', label: 'Custom charge', help: 'For bulky or special items: its own charge, which stays even above the free-delivery amount.' },
];
const RETURN_DAY_CHOICES = [2, 3, 5, 7, 10, 15, 30];
const chipClass = 'rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50';
const chipActiveClass = 'border-primary bg-primary-soft text-primary';

/** "50.1% OFF (₹250 Savings)": the discount, with one decimal as on the price tag. */
function DiscountChip({ pricing }) {
  if (!pricing.priceValid || pricing.mrp <= pricing.selling) return null;
  const percent = ((pricing.mrp - pricing.selling) / pricing.mrp) * 100;
  return (
    <span className="inline-flex rounded-md border border-success/25 bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
      {percent.toFixed(1)}% OFF ({formatCurrency(pricing.mrp - pricing.selling)} Savings)
    </span>
  );
}

/** A field label with something on its right, such as a character count. */
function LabelRow({ children, aside, className }) {
  return <div className={cn('relative', className)}><div className="absolute right-0 top-0 z-[1]">{aside}</div>{children}</div>;
}

const counter = (length, limit) => <span className="font-mono text-[11px] text-muted">{length} / {limit} chars</span>;

/** Step 1: what the product is and how it is described, with quick versions of the other steps. */
export function BasicsStep({ values, set, errors, mode, product, categories, categoryName, disabled }) {
  const [skuClash, setSkuClash] = useState(null);
  // Asks the server whether another product already has this SKU, so the answer comes before saving.
  const checkSku = async () => {
    const sku = values.sku.trim();
    if (!sku || !/^[A-Za-z0-9._-]+$/.test(sku) || sku === product?.sku) return;
    try {
      const found = await fetchProducts({ search: sku, limit: 20 });
      const other = found.items.find((item) => item.sku.toLowerCase() === sku.toLowerCase() && item.id !== product?.id);
      if (other) {
        const message = `The SKU "${sku}" is already used by "${other.name}". Every product needs its own SKU.`;
        setSkuClash(message);
        toast.error(message);
      } else {
        toast.success(`SKU ${sku} is available.`);
      }
    } catch (failure) {
      toast.error(`Could not check the SKU. ${getErrorMessage(failure)}`);
    }
  };
  const isCombo = values.kind === 'COMBO';
  const descriptionId = useId();
  const [isSeoOpen, setIsSeoOpen] = useState(Boolean(errors.slug));

  return (
    <div className="space-y-5">
      <FormSection icon="edit" title={isCombo ? 'Combo details' : 'Product details'} description="General identifiers, categories, and customer-facing descriptions.">
        <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          <LabelRow className="col-span-full" aside={counter(values.name.length, NAME_LIMIT)}>
            <TextField label={isCombo ? 'Combo name' : 'Product name'} required placeholder={isCombo ? 'e.g. Back to School Essentials' : 'e.g. Wooden Toys for your Kids - Montessori Natural Wood'} value={values.name} onChange={(event) => set('name', event.target.value)} onBlur={() => { const chosen = categories.find((item) => item.id === values.categoryId); if (!values.sku.trim() && values.name.trim() && chosen) set('sku', suggestSku(values.name, chosen.name)); }} error={errors.name} maxLength={NAME_LIMIT} />
          </LabelRow>
          <SelectField label="Category" required value={values.categoryId} onChange={(event) => {
            const id = event.target.value;
            set('categoryId', id);
            // Saves typing: a SKU is suggested once the name and category are known. It can still be changed.
            const chosen = categories.find((item) => item.id === id);
            if (!values.sku.trim() && values.name.trim() && chosen) set('sku', suggestSku(values.name, chosen.name));
          }} error={errors.categoryId}>
            <option value="">Choose a category</option>
            {orderCategories(categories).map(({ category, label }) => <option key={category.id} value={category.id}>{label.replaceAll(' › ', ' > ')}{category.isActive ? '' : ' (inactive)'}</option>)}
          </SelectField>
          <TextField label="Brand" placeholder="e.g. WoodCraft Inc." value={values.brand} onChange={(event) => set('brand', event.target.value)} error={errors.brand} maxLength={100} />
          <div className="sm:col-span-2 2xl:col-span-1">
            <FieldShell label="SKU & Barcode Identifier" required error={errors.sku ?? skuClash} hint="Unique stock keeper number used for inventory counts and order slips.">
              {({ id, describedBy }) => (
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm tracking-[-2px] text-muted">|||</span>
                    <input id={id} required aria-invalid={errors.sku || skuClash ? true : undefined} aria-describedby={describedBy} placeholder={isCombo ? 'COMBO-SCHOOL-01' : 'WOODEN001'} value={values.sku} onChange={(event) => { setSkuClash(null); set('sku', event.target.value.toUpperCase()); }} onBlur={checkSku} maxLength={64} className={cn(controlClass(errors.sku || skuClash), 'min-h-10 pl-10 font-mono tracking-wide')} />
                  </div>
                  <Button disabled={disabled || values.name.trim() === ''} onClick={() => { setSkuClash(null); set('sku', suggestSku(values.name, categoryName)); }}>
                    <Icon name="refresh" className="h-4 w-4" /> {values.sku ? 'Regenerate' : 'Generate'}
                  </Button>
                </div>
              )}
            </FieldShell>
          </div>
          <div className="col-span-full">
            <LabelRow aside={counter(values.description.length, DESCRIPTION_LIMIT)}>
              <FieldShell label="Description" required error={errors.description}>
                {({ describedBy }) => (
                  <div>
                    <ListToolbar textareaId={descriptionId} value={values.description} onChange={(next) => set('description', next)} disabled={disabled} />
                    <textarea id={descriptionId} required rows={5} aria-invalid={errors.description ? true : undefined} aria-describedby={describedBy} placeholder="What customers receive, its size, material, age group and key features." value={values.description} onChange={(event) => set('description', event.target.value)} maxLength={DESCRIPTION_LIMIT} className={cn(controlClass(errors.description), 'rounded-t-none py-2')} />
                  </div>
                )}
              </FieldShell>
            </LabelRow>
          </div>
        </div>
        <div className="mt-4">
          <button type="button" aria-expanded={isSeoOpen} onClick={() => setIsSeoOpen((open) => !open)} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary">
            <Icon name="chevronRight" className={cn('h-4 w-4 transition-transform', isSeoOpen && 'rotate-90')} /> Custom product URL &amp; SEO handle (optional)
          </button>
          {isSeoOpen || errors.slug ? (
            <div className="mt-3">
              <TextField label="URL handle (slug)" hint={mode === 'create' ? 'Leave blank to build it from the product name.' : 'Used in this product’s web address.'} placeholder="e.g. wooden-toys-montessori-natural" value={values.slug} onChange={(event) => set('slug', event.target.value)} error={errors.slug} maxLength={100} />
            </div>
          ) : null}
        </div>
      </FormSection>

    </div>
  );
}

/** Step 2: combo contents, then the full media manager. */
export function MediaStep({ values, set, errors, disabled, library, facts }) {
  const isCombo = values.kind === 'COMBO';
  const [isAddressOpen, setIsAddressOpen] = useState(false);
  const videos = values.media.filter((item) => item.mediaType === 'VIDEO').length;
  const knownBytes = values.media.reduce((sum, item) => sum + (facts[item.url]?.bytes ?? 0), 0);
  const pictures = values.media.filter((item) => item.mediaType === 'IMAGE');
  const cover = pictures[0];
  const standards = [
    { label: 'Cover photo is square (1:1)', done: isSquare(facts[cover?.url]) },
    { label: 'Cover is at least 1200 × 1200 px', done: isSharp(facts[cover?.url]) },
    { label: '3 or more photos: angles, box, in use', done: pictures.length >= 3 },
    { label: 'Every photo has a short description', done: values.media.length > 0 && values.media.every((item) => item.altText) },
  ];
  // The grid takes over as soon as there is a photo, or one on its way.
  const hasGallery = values.media.length > 0 || library.notes.some((note) => note.state === 'uploading');
  const standardsMet = standards.filter((item) => item.done).length;

  return (
    <div className="space-y-5">
      {isCombo ? (
        <FormSection icon="inventory" title="Combo contents" description="Choose at least two products and how many of each go in one combo." aside={<span className="text-xs text-muted">{values.comboComponents.length} products</span>}>
          <ComboEditor value={values.comboComponents} onChange={(value) => set('comboComponents', value)} disabled={disabled} />
          {errors.comboComponents ? <p role="alert" className="mt-3 text-sm text-danger">{errors.comboComponents}</p> : null}
        </FormSection>
      ) : null}

      <FormSection
        icon="image"
        title="Photos & videos"
        description="Pictures and short videos of the product."
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setIsAddressOpen((open) => !open)} disabled={disabled} aria-expanded={isAddressOpen}>
              <Icon name="link" className="h-4 w-4" /> From a link
            </Button>
            <Button variant="primary" onClick={library.openPicker} disabled={disabled || library.isFull} loading={library.isUploading}>
              {library.isUploading ? 'Uploading…' : <><Icon name="upload" className="h-4 w-4" /> Upload</>}
            </Button>
          </div>
        }>
        <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <span className="font-semibold text-fg">{values.media.length} of {MAX_MEDIA} added</span>
          <span className="text-muted">{videos} of {MAX_VIDEOS} videos{knownBytes ? ` · ${(knownBytes / (1024 * 1024)).toFixed(1)} MB` : ''}</span>
          <span className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-bg" aria-hidden="true"><span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${(values.media.length / MAX_MEDIA) * 100}%` }} /></span>
        </div>
        {isAddressOpen ? <div className="mb-4 rounded-xl border border-line bg-bg p-4"><MediaAddressField library={library} disabled={disabled} label="Public image or video address" buttonLabel="Add" /></div> : null}
        {hasGallery ? null : <MediaDropzone library={library} disabled={disabled} />}
        <div className="mt-3"><MediaUploadNotes library={library} /></div>
        {errors.images ? <p role="alert" className="mt-3 text-sm font-medium text-danger">{errors.images}</p> : null}
        {hasGallery ? <MediaGallery library={library} facts={facts} disabled={disabled} productName={values.name} /> : null}

        <div className="mt-5 border-t border-line pt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-fg">For the best listing</p>
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', standardsMet === standards.length ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning')}>{standardsMet} of {standards.length} done</span>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {standards.map((item) => (
              <li key={item.label} className={cn('flex items-start gap-2 text-xs', item.done ? 'text-muted' : 'text-fg')}>
                <span className={cn('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full', item.done ? 'bg-success text-white' : 'border border-line')}>{item.done ? <Icon name="check" className="h-3 w-3" /> : null}</span>
                {item.label}
              </li>
            ))}
          </ul>
        </div>
      </FormSection>
    </div>
  );
}

/** How healthy a margin is, in plain words. */
function marginHealth(percent) {
  if (percent < 0) return { label: 'Selling at a loss', tone: 'bg-danger-soft text-danger' };
  if (percent < 10) return { label: 'Low margin', tone: 'bg-warning-soft text-warning' };
  if (percent < 30) return { label: 'Fair margin', tone: 'bg-info-soft text-info' };
  return { label: 'Healthy', tone: 'bg-success-soft text-success' };
}

/** Step 3: price and cost, tax and packs, stock, visibility and package size. */
/** The discount off MRP a price works out to, unless one of the quick buttons already shows it. */
function customPercent(mrp, price, presets) {
  if (!(mrp > 0) || price === null || !(price > 0) || price >= mrp) return null;
  const percent = Math.round(((mrp - price) / mrp) * 10000) / 100;
  return presets.includes(percent) ? null : percent;
}

export function PricingStep({ values, set, errors, mode, product, pricing, disabled }) {
  const isCombo = values.kind === 'COMBO';
  const health = pricing.marginPercent === null ? null : marginHealth(pricing.marginPercent);
  const openingStock = /^\d+$/.test(values.openingStock.trim()) ? Number(values.openingStock) : 0;
  const onHand = mode === 'create' ? openingStock : product.stockQuantity;
  const reserved = mode === 'create' ? 0 : product.reservedQuantity;
  const available = onHand - reserved;
  const packs = (product?.variants ?? []).filter((pack) => pack.isActive);
  const threshold = Number(values.lowStockThreshold) || 0;
  const stockTone = available <= 0 ? 'text-danger' : available <= threshold ? 'text-warning' : 'text-success';

  return (
    <div className="space-y-5">
      <FormSection icon="rupee" title="Price" description="What customers pay, and what it costs you.">
        <div className="grid gap-4 sm:grid-cols-3">
          <MoneyField label="MRP (printed price)" required placeholder="0" hint="The price printed on the pack." value={values.mrp} onChange={(event) => set('mrp', event.target.value)} onBlur={() => { if (values.mrp.trim() && !values.sellingPrice.trim()) set('sellingPrice', values.mrp); }} error={errors.mrpPaise} />
          <MoneyField label="Selling price" required placeholder="0" hint="What the customer pays. Includes GST." value={values.sellingPrice} onChange={(event) => set('sellingPrice', event.target.value)} error={errors.sellingPricePaise} />
          <MoneyField label="Your cost (optional)" placeholder="0" hint="Never shown to customers." value={values.costPrice} onChange={(event) => set('costPrice', event.target.value)} error={errors.procurementCostPaise} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">Quick discount off MRP:</span>
          {[5, 10, 15, 20, 30, 50].map((percent) => (
            <button key={percent} type="button" disabled={disabled || pricing.mrp === null || !(pricing.mrp > 0)} onClick={() => set('sellingPrice', paiseToRupeeInput(Math.round((pricing.mrp * (100 - percent)) / 100)))} className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50">
              {percent}%
            </button>
          ))}
          <PercentInput current={customPercent(pricing.mrp, pricing.selling, [5, 10, 15, 20, 30, 50])} disabled={disabled || pricing.mrp === null || !(pricing.mrp > 0)} onApply={(percent) => set('sellingPrice', paiseToRupeeInput(Math.round((pricing.mrp * (100 - percent)) / 100)))} />
          <button type="button" disabled={disabled || !(pricing.mrp > 0)} onClick={() => set('sellingPrice', values.mrp)} className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50">No discount</button>
        </div>
        {pricing.profitPaise !== null && pricing.profitPaise < 0 ? (
          <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
            <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
            You would lose {formatCurrency(-pricing.profitPaise)} on every sale. The selling price is below your cost.
          </p>
        ) : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-line bg-bg p-4">
            <p className="text-xs text-muted">Customer sees</p>
            {pricing.priceValid ? (
              <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <span className="text-xl font-semibold tabular-nums text-fg">{formatCurrency(pricing.selling)}</span>
                {pricing.mrp > pricing.selling ? <span className="text-sm tabular-nums text-muted line-through">{formatCurrency(pricing.mrp)}</span> : null}
              </p>
            ) : <p className="mt-1 text-sm text-muted">Enter MRP and selling price</p>}
            <div className="mt-1.5"><DiscountChip pricing={pricing} /></div>
          </div>
          <div className="rounded-xl border border-line bg-bg p-4">
            <p className="text-xs text-muted">Profit per {isCombo ? 'combo' : 'unit'}</p>
            {pricing.profitPaise !== null ? (
              <>
                <p className={cn('mt-1 text-xl font-semibold tabular-nums', pricing.profitPaise < 0 ? 'text-danger' : 'text-fg')}>{formatCurrency(pricing.profitPaise)}</p>
                <p className="mt-1.5 text-xs text-muted">{pricing.gstRate ? `${formatCurrency(pricing.profitAfterGstPaise)} after ${pricing.gstRate}% GST` : 'Before delivery costs'}</p>
              </>
            ) : <p className="mt-1 text-sm text-muted">Add your cost to see it</p>}
          </div>
          <div className="rounded-xl border border-line bg-bg p-4">
            <p className="text-xs text-muted">Margin</p>
            {health ? (
              <>
                <p className="mt-1 text-xl font-semibold tabular-nums text-fg">{pricing.marginPercent.toFixed(1)}%</p>
                <p className={cn('mt-1.5 inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold', health.tone)}>{health.label}</p>
              </>
            ) : <p className="mt-1 text-sm text-muted">Add your cost to see it</p>}
          </div>
        </div>

        <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-[minmax(0,1fr)_9rem]">
          <SelectField label="GST slab" value={values.gstRate} onChange={(event) => set('gstRate', event.target.value)} error={errors.gstRatePercent} hint={pricing.gstRate !== null && pricing.priceValid ? `Price before GST ${formatCurrency(pricing.selling - pricing.gstPaise)} + GST ${formatCurrency(pricing.gstPaise)} (${pricing.gstRate}%) = ${formatCurrency(pricing.selling)}.` : 'Prices on DoorKart include GST.'}>
            <option value="">Not set</option>
            {GST_RATES.map((rate) => <option key={rate} value={String(rate)}>{rate}% GST</option>)}
          </SelectField>
          <TextField label="HSN code" inputMode="numeric" placeholder="95030010" value={values.hsnCode} onChange={(event) => set('hsnCode', event.target.value.replace(/D/g, ''))} error={errors.hsnCode} maxLength={8} className={cn(controlClass(errors.hsnCode), 'min-h-10 font-mono')} />
        </div>

        <SaleBlock values={values} set={set} errors={errors} pricing={pricing} disabled={disabled} saved={mode === 'edit' ? product : null} />

        {isCombo ? null : (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line p-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg">Quantity packs <span className="ml-1 text-xs font-normal text-muted">optional</span></p>
              {packs.length > 0 ? (
                <ul className="mt-1.5 flex flex-wrap gap-2">
                  {packs.map((pack) => {
                    const saving = pricing.selling ? Math.round((1 - pack.sellingPricePaise / pack.unitsPerPack / pricing.selling) * 100) : 0;
                    return (
                      <li key={pack.id} className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs text-fg">
                        {pack.label} · <span className="font-semibold">{formatCurrency(pack.sellingPricePaise)}</span>{saving > 0 ? <span className="text-success"> · save {saving}%</span> : null}
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="mt-0.5 text-xs text-muted">{mode === 'create' ? 'Sell a 3-pack or 10-pack at its own price. Choose "Publish & add packs" when you publish.' : 'No packs yet.'}</p>}
            </div>
            {mode === 'edit' ? <a href="#quantity-packs" className="text-xs font-semibold text-primary hover:underline">Manage packs</a> : null}
          </div>
        )}
      </FormSection>

      {isCombo ? (
        <FormSection icon="inventory" title="Stock" description="A combo has no stock of its own.">
          <p className="text-sm text-muted">How many combos you can sell is worked out from the products inside. Each order reserves the quantities listed in the combo contents.</p>
          <Link href="/inventory" className="mt-3 inline-block text-sm font-medium text-primary hover:underline">Manage component stock</Link>
        </FormSection>
      ) : (
        <FormSection icon="inventory" title="Stock" description="What is on your shelf and when to be warned." aside={<span className={cn('text-sm font-semibold tabular-nums', stockTone)}>{Math.max(available, 0)} available</span>}>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-line p-3">
              <p className="text-xs text-muted">{mode === 'create' ? 'Opening stock' : 'On hand'}</p>
              {mode === 'create' ? (
                <div className="mt-1">
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label="One less" disabled={disabled || openingStock <= 0} onClick={() => set('openingStock', String(Math.max(0, openingStock - 1)))} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-lg text-fg hover:bg-bg disabled:opacity-40">−</button>
                    <input type="number" min={0} max={MAX_UNITS} step={1} aria-label="Opening stock" value={values.openingStock} disabled={disabled} onChange={(event) => set('openingStock', event.target.value)} aria-invalid={errors.stockQuantity ? true : undefined} className={cn(controlClass(errors.stockQuantity), 'min-h-10 min-w-0 text-center text-lg font-semibold')} />
                    <button type="button" aria-label="One more" disabled={disabled} onClick={() => set('openingStock', String(openingStock + 1))} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-lg text-fg hover:bg-bg disabled:opacity-40">+</button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[10, 25, 50, 100].map((amount) => (
                      <button key={amount} type="button" disabled={disabled} onClick={() => set('openingStock', String(openingStock + amount))} className="rounded-full border border-line px-2 py-0.5 text-[11px] font-medium text-muted hover:border-primary hover:text-primary">+{amount}</button>
                    ))}
                  </div>
                </div>
              ) : <p className="mt-1 text-xl font-semibold tabular-nums text-fg">{onHand}</p>}
            </div>
            <div className="rounded-xl border border-line p-3">
              <p className="text-xs text-muted">Held by open orders</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-muted">{reserved}</p>
            </div>
            <div className="rounded-xl border border-line bg-bg p-3">
              <p className="text-xs text-muted">Free to sell</p>
              <p className={cn('mt-1 text-xl font-semibold tabular-nums', stockTone)}>{available}</p>
            </div>
          </div>
          {errors.stockQuantity ? <p role="alert" className="mt-2 text-xs font-medium text-danger">Opening stock: {errors.stockQuantity}</p> : null}
          {mode === 'create' && openingStock > 0 && pricing.priceValid ? (
            <p className="mt-3 text-xs text-muted">
              Stock on the shelf is worth <strong className="text-fg">{formatCurrency(openingStock * pricing.selling)}</strong> at the selling price{pricing.cost ? <>, and cost you <strong className="text-fg">{formatCurrency(openingStock * pricing.cost)}</strong></> : null}.
            </p>
          ) : null}
          {available > 0 && threshold > 0 && available <= threshold ? <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">This is already at or below the low-stock level of {threshold}, so it will show as low stock straight away.</p> : null}
          {mode === 'edit' ? <Link href="/inventory" className="mt-2 inline-block text-xs font-medium text-primary hover:underline">Change stock in Inventory, where every change is recorded</Link> : null}

          <div className="mt-5 grid gap-4 border-t border-line pt-5 md:grid-cols-2">
            <TextField label="Warn me when stock falls to" type="number" min={0} max={MAX_UNITS} step={1} hint="The dashboard lists the product as low stock at this level." value={values.lowStockThreshold} onChange={(event) => set('lowStockThreshold', event.target.value)} error={errors.lowStockThreshold} />
            <div className="flex items-start justify-between gap-4 rounded-xl border border-line p-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-fg">Take orders when out of stock</p>
                <p className="mt-1 text-xs text-muted">{values.allowBackorder ? 'Customers see "Ships after restock" and you deliver once stock arrives.' : 'The product shows "Sold out" at 0 units.'}</p>
                {errors.allowBackorder ? <p role="alert" className="mt-1 text-xs font-medium text-danger">{errors.allowBackorder}</p> : null}
              </div>
              <Switch checked={values.allowBackorder} onChange={(event) => set('allowBackorder', event.target.checked)} disabled={disabled} label={values.allowBackorder ? 'On' : 'Off'} />
            </div>
          </div>
        </FormSection>
      )}

      <FormSection icon="products" title="Minimum order quantity" description="The fewest pieces a customer can buy in one order.">
        <div className="grid gap-4 md:grid-cols-2">
          <TextField
            label="Minimum pieces per order"
            type="number"
            min={1}
            max={MAX_MIN_ORDER_QUANTITY}
            step={1}
            hint={`1 means no minimum. At most ${MAX_MIN_ORDER_QUANTITY}.`}
            value={values.minOrderQuantity}
            onChange={(event) => set('minOrderQuantity', event.target.value)}
            error={errors.minOrderQuantity}
          />
          <div className="rounded-xl border border-line bg-bg p-3 text-xs text-muted">
            {Number(values.minOrderQuantity) > 1 ? (
              <>
                Customers must buy at least <strong className="text-fg">{values.minOrderQuantity}</strong>
                {isCombo ? ' combos' : ' pieces'} in one order, and the app starts the counter there.
                {!isCombo && packs.length > 0 ? ' Packs count by the pieces inside them.' : null}
                {!isCombo && Number(values.minOrderQuantity) > Math.max(available, 0) && !values.allowBackorder ? (
                  <span className="mt-1 block text-warning">Fewer than that are available now, so customers will see it as out of stock.</span>
                ) : null}
              </>
            ) : 'Customers can buy any number, starting from 1.'}{' '}
            Past orders are never affected.
          </div>
        </div>
      </FormSection>

      <FormSection icon="delivery" title="Delivery charge" description="How this item affects the order's one delivery charge.">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Delivery charge">
          {DELIVERY_MODES.map((mode) => (
            <button
              key={mode.value}
              type="button"
              role="radio"
              aria-checked={values.deliveryChargeMode === mode.value}
              disabled={disabled}
              onClick={() => set('deliveryChargeMode', mode.value)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                values.deliveryChargeMode === mode.value ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-fg hover:border-primary hover:text-primary'
              )}>
              {mode.label}
            </button>
          ))}
        </div>
        {values.deliveryChargeMode === 'CUSTOM' ? (
          <div className="mt-4 max-w-xs">
            <MoneyField label="Delivery charge for this item" required placeholder="0" hint="Charged once per order, whatever the quantity." value={values.deliveryCharge} onChange={(event) => set('deliveryCharge', event.target.value)} error={errors.deliveryChargePaise} />
          </div>
        ) : null}
        <p className="mt-3 text-xs text-muted">
          {DELIVERY_MODES.find((mode) => mode.value === values.deliveryChargeMode)?.help}{' '}
          An order pays one delivery charge: the highest that applies to its items. Past orders keep what they were charged.
        </p>
      </FormSection>

      <FormSection
        icon="returns"
        title="Returns"
        description="Whether customers can ask to return it from the DoorKart app, and for how long."
        aside={<Switch checked={values.isReturnable} onChange={(event) => set('isReturnable', event.target.checked)} disabled={disabled} label={values.isReturnable ? 'Returnable' : 'Not returnable'} />}>
        {values.isReturnable ? (
          <div>
            <p className="text-xs font-medium text-fg">Return within</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" disabled={disabled} onClick={() => set('returnWindowDays', '')} aria-pressed={values.returnWindowDays === ''} className={cn(chipClass, values.returnWindowDays === '' && chipActiveClass)}>Shop default</button>
              {RETURN_DAY_CHOICES.map((days) => (
                <button key={days} type="button" disabled={disabled} onClick={() => set('returnWindowDays', String(days))} aria-pressed={values.returnWindowDays === String(days)} className={cn(chipClass, values.returnWindowDays === String(days) && chipActiveClass)}>
                  {days} days
                </button>
              ))}
              <input type="number" min={1} max={60} step={1} aria-label="Return days (custom)" placeholder="Other" value={RETURN_DAY_CHOICES.includes(Number(values.returnWindowDays)) ? '' : values.returnWindowDays} disabled={disabled} onChange={(event) => set('returnWindowDays', event.target.value)} aria-invalid={errors.returnWindowDays ? true : undefined} className={cn(controlClass(errors.returnWindowDays), 'h-9 w-24 text-sm')} />
            </div>
            {errors.returnWindowDays ? <p role="alert" className="mt-1 text-xs font-medium text-danger">{errors.returnWindowDays}</p> : null}
          </div>
        ) : null}
        <p className="mt-3 text-xs text-muted">
          {values.isReturnable
            ? values.returnWindowDays === '' ? 'Customers can ask within the return window set in Settings.' : `Customers can ask within ${values.returnWindowDays} days of delivery.`
            : 'Customers cannot ask to return it in the app. Damaged or wrong items can still be reported to you, and you can accept a return from the order page.'}{' '}
          Orders keep the terms they were placed with, so changing them never affects past purchases.
        </p>
        {errors.isReturnable ? <p role="alert" className="mt-1 text-xs font-medium text-danger">{errors.isReturnable}</p> : null}
      </FormSection>

      <FormSection
        icon="eye"
        title="Open-box delivery"
        description="The customer checks the item at the door before accepting it."
        aside={<Switch checked={values.openBoxDelivery} onChange={(event) => set('openBoxDelivery', event.target.checked)} disabled={disabled} label={values.openBoxDelivery ? 'On' : 'Off'} />}>
        <p className="text-xs text-muted">
          Turn it on for items customers can safely inspect, and leave it off for sealed items. Saved now; customers and riders
          only see it once open-box delivery is switched on for the shop.
        </p>
      </FormSection>

      <FormSection icon="eye" title="Visibility" description="Who can find this in the DoorKart app." aside={<Switch checked={values.isActive} onChange={(event) => set('isActive', event.target.checked)} disabled={disabled} label={values.isActive ? 'Live' : 'Hidden'} />}>
        {!values.isActive ? <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">Hidden products are saved, but customers cannot see or order them.</p> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <ToggleCard icon="star" checked={values.isFeatured} onChange={(event) => set('isFeatured', event.target.checked)} disabled={disabled} title="Featured" description="Shown under Our picks in the app and Featured on the website." />
          <ToggleCard icon="bell" checked={values.isNew} onChange={(event) => set('isNew', event.target.checked)} disabled={disabled} title="New arrival" description="Listed in New Arrivals with a New tag." />
        </div>
      </FormSection>

      <details className="group rounded-2xl border border-line bg-surface shadow-sm" open={['weight', 'length', 'width', 'height'].some((key) => values[key]) || undefined}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <span className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-tint text-primary"><Icon name="delivery" className="h-[18px] w-[18px]" /></span>
            <span><span className="block text-[15px] font-bold text-fg">Weight &amp; size</span><span className="block text-xs text-muted">Optional. Helps plan deliveries.</span></span>
          </span>
          <Icon name="chevronDown" className="h-4 w-4 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="grid grid-cols-2 gap-4 border-t border-line p-4 sm:grid-cols-4 sm:p-5">
          <UnitField label="Weight" unit="g" placeholder="420" value={values.weight} onChange={(event) => set('weight', event.target.value)} error={errors.weightGrams} />
          <UnitField label="Length" unit="cm" placeholder="22" value={values.length} onChange={(event) => set('length', event.target.value)} error={errors.lengthMm} />
          <UnitField label="Width" unit="cm" placeholder="18" value={values.width} onChange={(event) => set('width', event.target.value)} error={errors.widthMm} />
          <UnitField label="Height" unit="cm" placeholder="8" value={values.height} onChange={(event) => set('height', event.target.value)} error={errors.heightMm} />
        </div>
      </details>
    </div>
  );
}
