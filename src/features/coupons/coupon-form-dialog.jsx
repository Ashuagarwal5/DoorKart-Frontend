'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { changesOf, readForm, summarize, toForm } from '@/features/coupons/coupon-model';
import { createCoupon, updateCoupon } from '@/services/api/admin-api';
import { describeApiError, toApiError } from '@/services/api/api-error';
import { cn } from '@/utils/cn';
import { shopDayKey } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

const KINDS = [
  { value: 'AMOUNT', label: 'Rupees off', example: '₹50 off' },
  { value: 'PERCENT', label: 'Percentage off', example: '10% off' },
];

/** `coupon`: null creates a new one. */
export function CouponFormDialog({ open, coupon, onClose, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} wide title={coupon ? `Edit ${coupon.code}` : 'Create a coupon'} description="Customers type the code at website checkout. It comes off the items, not the delivery charge.">
      <CouponForm coupon={coupon} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function Section({ title, children }) {
  return (
    <fieldset className="rounded-xl border border-line p-4">
      <legend className="px-1 text-xs font-semibold uppercase tracking-[0.06em] text-muted">{title}</legend>
      {children}
    </fieldset>
  );
}

function CouponForm({ coupon, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(() => toForm(coupon));
  // Mistakes appear on the first try to save, then follow what is typed.
  const [isTried, setIsTried] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const set = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setServerErrors({});
  };
  const typed = (key) => (event) => set(key)(event.target.value);

  // Orders already used it: its terms are what those customers were promised.
  const isLocked = isSaving || Boolean(coupon?.termsLocked);
  const checked = readForm(form);
  const errors = { ...(isTried ? checked.errors : {}), ...serverErrors };
  const { offer, largestCostPaise, isRisky } = summarize(checked);

  const submit = async (event) => {
    event.preventDefault();
    if (isSaving) return;
    setIsTried(true);
    setFormError(null);
    if (!checked.input) return;
    const body = coupon ? changesOf(coupon, checked.input) : checked.input;
    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }
    setIsSaving(true);
    try {
      await (coupon ? updateCoupon(coupon.id, body) : createCoupon(body));
      toast.success(coupon ? 'Coupon updated.' : `${checked.input.code} created.`);
      onSaved();
      onClose();
    } catch (failure) {
      const error = toApiError(failure);
      if (error.code === 'VALIDATION_ERROR' && Object.keys(error.fieldErrors).length > 0) setServerErrors(error.fieldErrors);
      else if (error.code === 'DUPLICATE_CODE') setServerErrors({ code: error.message });
      else setFormError(describeApiError(error));
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      ) : null}
      {coupon?.termsLocked ? (
        <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-fg">
          <Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          Orders have used this coupon, so its discount and rules stay as they are. You can still change the last day, the total uses and who sees it.
        </p>
      ) : null}

      <Section title="Discount">
        <div className="space-y-4">
          <div role="radiogroup" aria-label="Kind of discount" className="grid grid-cols-2 gap-2">
            {KINDS.map((kind) => (
              <label
                key={kind.value}
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm focus-within:ring-2 focus-within:ring-primary/40',
                  form.type === kind.value ? 'border-primary bg-primary-soft' : 'border-line',
                  isLocked && 'cursor-not-allowed opacity-60'
                )}>
                <input type="radio" name="coupon-type" value={kind.value} checked={form.type === kind.value} onChange={() => set('type')(kind.value)} disabled={isLocked} className="h-4 w-4 accent-primary" />
                <span>
                  <span className="block font-semibold text-fg">{kind.label}</span>
                  <span className="block text-xs text-muted">{kind.example}</span>
                </span>
              </label>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Code" required autoFocus={!coupon} autoComplete="off" spellCheck={false} placeholder="WELCOME50" hint="Short and easy to type." value={form.code} onChange={(event) => set('code')(event.target.value.toUpperCase())} error={errors.code} maxLength={20} disabled={isLocked} />
            {form.type === 'AMOUNT' ? (
              <TextField label="Discount (₹)" required inputMode="decimal" placeholder="e.g. 50" value={form.amount} onChange={typed('amount')} error={errors.amountPaise} disabled={isLocked} />
            ) : (
              <TextField label="Percentage (%)" required inputMode="numeric" placeholder="e.g. 10" value={form.percent} onChange={typed('percent')} error={errors.percent} disabled={isLocked} />
            )}
            {form.type === 'PERCENT' ? (
              <TextField label="Largest discount (₹)" required inputMode="decimal" placeholder="e.g. 100" hint="The most one order can save." value={form.maxDiscount} onChange={typed('maxDiscount')} error={errors.maxDiscountPaise} disabled={isLocked} />
            ) : null}
            <TextField label="Minimum order (₹)" inputMode="decimal" placeholder="None" hint="Optional. Counts the items, before the coupon." value={form.minimumOrder} onChange={typed('minimumOrder')} error={errors.minimumOrderPaise} disabled={isLocked} />
          </div>
        </div>
      </Section>

      <Section title="When and how often">
        <div className="grid gap-4 sm:grid-cols-2">
          <DatePicker label="First day" value={form.startsOn} max={form.endsOn || undefined} clearable={false} onChange={set('startsOn')} error={errors.startsOn} disabled={isLocked} />
          <DatePicker label="Last day" value={form.endsOn} min={form.startsOn > shopDayKey() ? form.startsOn : shopDayKey()} placeholder="Choose a day" clearable={false} hint="It works until the end of this day." onChange={set('endsOn')} error={errors.endsOn} disabled={isSaving} />
          <TextField label="Total uses" required inputMode="numeric" placeholder="e.g. 100" hint={coupon?.usedCount ? `Used ${coupon.usedCount} ${coupon.usedCount === 1 ? 'time' : 'times'} so far.` : 'For all customers together.'} value={form.maxUses} onChange={typed('maxUses')} error={errors.maxUses} disabled={isSaving} />
          <TextField label="Uses per customer" required inputMode="numeric" hint={form.firstOrderOnly ? 'A first order happens once.' : undefined} value={form.firstOrderOnly ? '1' : form.usesPerCustomer} onChange={typed('usesPerCustomer')} error={errors.usesPerCustomer} disabled={isLocked || form.firstOrderOnly} />
        </div>
      </Section>

      <Section title="Who can use it">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <Switch label="First order only" checked={form.firstOrderOnly} onChange={(event) => set('firstOrderOnly')(event.target.checked)} disabled={isLocked} />
            <span className="text-xs text-muted">For customers who have never ordered.</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <Switch label="Show at checkout" checked={form.isPublic} onChange={(event) => set('isPublic')(event.target.checked)} disabled={isSaving} />
            <span className="text-xs text-muted">{form.isPublic ? 'Shown to every customer who can use it.' : 'Private: only people you give the code to.'}</span>
          </div>
        </div>
      </Section>

      {offer ? <p className="rounded-xl bg-tint px-4 py-3 text-sm text-fg">{offer}</p> : null}
      {isRisky ? (
        <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-fg">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          A small order could end up costing almost nothing. Set a minimum order well above the discount.
        </p>
      ) : null}

      <ModalActions>
        {largestCostPaise !== null ? (
          <p className="mr-auto self-center text-sm text-muted max-sm:col-span-2">
            Costs you at most <strong className="tabular-nums text-fg">{formatCurrency(largestCostPaise)}</strong> if every use is taken
          </p>
        ) : null}
        <Button onClick={onClose} disabled={isSaving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={isSaving}>
          {coupon ? 'Save changes' : 'Create coupon'}
        </Button>
      </ModalActions>
    </form>
  );
}
