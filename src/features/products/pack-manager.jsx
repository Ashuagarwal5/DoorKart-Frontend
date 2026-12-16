'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { createPack, updatePack } from '@/services/api/admin-api';
import { getErrorMessage } from '@/services/api/api-error';
import { cn } from '@/utils/cn';
import { formatCurrency, paiseToRupeeInput, parseRupeesToPaise } from '@/utils/money';
import { FormSection, MoneyField, Switch } from './product-form-parts';

export function PackManager({ product, onSaved }) {
  const [isAdding, setIsAdding] = useState(false);
  if (product.kind === 'COMBO') return null;
  const packs = product.variants ?? [];
  return (
    <FormSection
      icon="inventory"
      title="Quantity packs"
      description="Sell 3 or 10 at a lower price each. Packs use units from the same stock. A pack's size stays fixed; turn it off to stop selling it."
      aside={isAdding ? null : <Button variant="primary" onClick={() => setIsAdding(true)}>+ Add pack</Button>}>
      <div className="space-y-4">
        {packs.length === 0 && !isAdding ? (
          <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center">
            <p className="text-sm font-semibold text-fg">No packs yet</p>
            <p className="mt-1 text-xs text-muted">Customers buy single units at {formatCurrency(product.sellingPricePaise)}. Add a pack to offer a better price for more.</p>
          </div>
        ) : null}
        {packs.map((pack) => <PackForm key={pack.id} productId={product.id} pack={pack} unitPricePaise={product.sellingPricePaise} onSaved={onSaved} />)}
        {isAdding ? <PackForm key={product.updatedAt} productId={product.id} unitPricePaise={product.sellingPricePaise} onSaved={() => { setIsAdding(false); onSaved(); }} onCancel={() => setIsAdding(false)} /> : null}
      </div>
    </FormSection>
  );
}

const EMPTY_PACK = { label: '', sku: '', units: '3', mrp: '', price: '', active: true };

function PackForm({ productId, pack, unitPricePaise, onSaved, onCancel }) {
  const [values, setValues] = useState(() =>
    pack
      ? { label: pack.label, sku: pack.sku, units: String(pack.unitsPerPack), mrp: paiseToRupeeInput(pack.mrpPaise), price: paiseToRupeeInput(pack.sellingPricePaise), active: pack.isActive }
      : EMPTY_PACK
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  const set = (key, value) => setValues((current) => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    const mrpPaise = parseRupeesToPaise(values.mrp);
    const sellingPricePaise = parseRupeesToPaise(values.price);
    if (!values.label.trim() || !values.sku.trim() || mrpPaise === null || sellingPricePaise === null || sellingPricePaise > mrpPaise || !/^\d+$/.test(values.units) || Number(values.units) < 2 || Number(values.units) > 10000) {
      const problem = 'Enter a label, SKU, whole pack size of 2–10,000, and valid prices with selling price at or below MRP.';
      setError(problem);
      toast.error(problem);
      return;
    }
    setBusy(true);
    try {
      const body = { label: values.label.trim(), sku: values.sku.trim(), mrpPaise, sellingPricePaise, isActive: values.active };
      if (pack) await updatePack(productId, pack.id, body);
      else await createPack(productId, { ...body, unitsPerPack: Number(values.units) });
      toast.success(pack ? `Pack "${values.label.trim()}" updated.` : `Pack "${values.label.trim()}" added.`);
      if (!pack) setValues(EMPTY_PACK);
      onSaved();
    } catch (failure) {
      const message = getErrorMessage(failure);
      setError(message);
      toast.error(`The pack was not saved. ${message}`);
    } finally {
      setBusy(false);
    }
  }

  // What one unit costs inside this pack, against buying singly.
  const packPaise = parseRupeesToPaise(values.price);
  const unitsInPack = /^\d+$/.test(values.units) ? Number(values.units) : 0;
  const perUnit = packPaise !== null && unitsInPack >= 2
    ? `${formatCurrency(Math.round(packPaise / unitsInPack))} per unit${unitPricePaise > 0 && packPaise / unitsInPack < unitPricePaise ? ` · customers save ${Math.round((1 - packPaise / unitsInPack / unitPricePaise) * 100)}%` : ''}`
    : 'Enter the units and the pack price to see the price per unit.';

  return (
    <form onSubmit={submit} noValidate className={cn('rounded-xl border', pack ? 'border-line' : 'border-dashed border-primary/40')}>
      <div className={cn('flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-line px-4 py-2.5', pack ? 'bg-tint' : 'bg-primary-soft/40')}>
        <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
          {pack ? pack.label : 'Add a pack'}
          {pack ? <Badge tone={pack.isActive ? 'success' : 'neutral'}>{pack.isActive ? 'Selling' : 'Off'}</Badge> : null}
        </h3>
        <Switch label="Active" checked={values.active} disabled={busy} onChange={(event) => set('active', event.target.checked)} />
      </div>
      <fieldset disabled={busy} className="grid min-w-0 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <TextField required label="Pack name" placeholder="Pack of 3" value={values.label} maxLength={100} onChange={(event) => set('label', event.target.value)} />
        <TextField required label="Pack SKU" value={values.sku} maxLength={64} onChange={(event) => set('sku', event.target.value)} />
        <TextField required label="Units inside" type="number" min={2} max={10000} step={1} value={values.units} disabled={Boolean(pack)} onChange={(event) => set('units', event.target.value)} />
        <MoneyField required label="Pack MRP (₹)" value={values.mrp} onChange={(event) => set('mrp', event.target.value)} />
        <MoneyField required label="Pack selling price (₹)" value={values.price} onChange={(event) => set('price', event.target.value)} />
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
        <p className="text-xs text-muted">{perUnit}</p>
        <div className="flex gap-2">
          {onCancel ? <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button> : null}
          <Button type="submit" variant={pack ? 'secondary' : 'primary'} loading={busy}>{pack ? 'Save changes' : 'Add pack'}</Button>
        </div>
      </div>
      {error ? <p role="alert" className="mx-4 mb-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
    </form>
  );
}
