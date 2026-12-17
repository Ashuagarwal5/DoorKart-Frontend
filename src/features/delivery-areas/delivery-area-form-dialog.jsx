'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { createDeliveryArea, updateDeliveryArea } from '@/services/api/admin-api';
import { ApiError, describeApiError } from '@/services/api/api-error';
import { MAX_PAISE, formatCurrency, paiseToRupeeInput, parseRupeesToPaise } from '@/utils/money';

export function DeliveryAreaFormDialog({ open, area, onClose, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} wide title={area ? 'Edit delivery area' : 'Add delivery area'} description={area ? area.name : 'Customers pick an active area at checkout.'}>
      <DeliveryAreaForm area={area} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

/**
 * An optional rupee field. Blank is NOT zero: it means "no minimum" or "no free delivery",
 * and is sent as null. Zero is only ever sent if the admin actually types 0.
 */
function parseOptionalAmount(text) {
  if (text.trim() === '') {
    return { ok: true, paise: null };
  }
  const paise = parseRupeesToPaise(text);
  return paise === null || paise > MAX_PAISE ? { ok: false } : { ok: true, paise };
}

/** The rules as a customer would meet them, from what is typed so far. Null until the charge is valid. */
function describeRules(charge, minimum, freeAbove) {
  const chargePaise = parseRupeesToPaise(charge);
  const minimumResult = parseOptionalAmount(minimum);
  const freeResult = parseOptionalAmount(freeAbove);
  if (chargePaise === null || !minimumResult.ok || !freeResult.ok) return null;
  const parts = [
    chargePaise === 0
      ? 'Delivery is always free.'
      : freeResult.paise === null
        ? `Delivery costs ${formatCurrency(chargePaise)} on every order.`
        : `Delivery costs ${formatCurrency(chargePaise)}, free on orders of ${formatCurrency(freeResult.paise)} or more.`,
    minimumResult.paise === null ? 'No minimum order.' : `Orders below ${formatCurrency(minimumResult.paise)} are not accepted.`,
  ];
  return parts.join(' ');
}

function DeliveryAreaForm({ area, onClose, onSaved }) {
  const toast = useToast();
  const [name, setName] = useState(area?.name ?? '');
  const [pincode, setPincode] = useState(area?.pincode ?? '');
  const [charge, setCharge] = useState(area ? paiseToRupeeInput(area.deliveryChargePaise) : '');
  const [minimum, setMinimum] = useState(area?.minimumOrderPaise != null ? paiseToRupeeInput(area.minimumOrderPaise) : '');
  const [freeAbove, setFreeAbove] = useState(
    area?.freeDeliveryThresholdPaise != null ? paiseToRupeeInput(area.freeDeliveryThresholdPaise) : ''
  );
  const [isActive, setIsActive] = useState(area?.isActive ?? true);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }

    const found = {};
    if (name.trim() === '') found['name'] = 'Enter the area name.';
    if (pincode.trim() !== '' && !/^[1-9]\d{5}$/.test(pincode.trim())) found['pincode'] = 'A pincode has 6 digits.';

    const chargePaise = parseRupeesToPaise(charge);
    if (chargePaise === null || chargePaise > MAX_PAISE) {
      found['deliveryChargePaise'] = 'Enter an amount in rupees, like 30 or 30.50. Use 0 for free delivery.';
    }
    const minimumResult = parseOptionalAmount(minimum);
    if (!minimumResult.ok) found['minimumOrderPaise'] = 'Enter an amount in rupees, or leave it blank for no minimum.';
    const freeResult = parseOptionalAmount(freeAbove);
    if (!freeResult.ok) found['freeDeliveryThresholdPaise'] = 'Enter an amount in rupees, or leave it blank.';

    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0 || chargePaise === null || !minimumResult.ok || !freeResult.ok) {
      return;
    }

    const next = {
      name: name.trim(),
      pincode: pincode.trim() || null,
      deliveryChargePaise: chargePaise,
      minimumOrderPaise: minimumResult.paise,
      freeDeliveryThresholdPaise: freeResult.paise,
      isActive,
    };

    let input;
    if (area) {
      input = {};
      if (next.name !== area.name) input.name = next.name;
      if (next.pincode !== area.pincode) input.pincode = next.pincode;
      if (next.deliveryChargePaise !== area.deliveryChargePaise) input.deliveryChargePaise = next.deliveryChargePaise;
      if (next.minimumOrderPaise !== area.minimumOrderPaise) input.minimumOrderPaise = next.minimumOrderPaise;
      if (next.freeDeliveryThresholdPaise !== area.freeDeliveryThresholdPaise) {
        input.freeDeliveryThresholdPaise = next.freeDeliveryThresholdPaise;
      }
      if (next.isActive !== area.isActive) input.isActive = next.isActive;
      if (Object.keys(input).length === 0) {
        onClose();
        return;
      }
    } else {
      input = next;
    }

    setIsSaving(true);
    try {
      if (area) {
        await updateDeliveryArea(area.id, input);
        toast.success('Delivery area updated.');
      } else {
        await createDeliveryArea(input);
        toast.success('Delivery area created.');
      }
      onSaved();
      onClose();
    } catch (error) {
      const apiError = error instanceof ApiError ? error : new ApiError('SERVER_ERROR', 'Something went wrong.');
      if (apiError.code === 'VALIDATION_ERROR' && Object.keys(apiError.fieldErrors).length > 0) {
        setErrors(apiError.fieldErrors);
      } else if (apiError.code === 'DUPLICATE_NAME') {
        setErrors({ name: apiError.message });
      } else {
        setFormError(describeApiError(apiError));
      }
      setIsSaving(false);
    }
  };

  const rules = describeRules(charge, minimum, freeAbove);

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Area name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} error={errors['name']} maxLength={100} disabled={isSaving} />
        <TextField label="Pincode" inputMode="numeric" hint="Optional. 6 digits." value={pincode} onChange={(e) => setPincode(e.target.value)} error={errors['pincode']} maxLength={6} disabled={isSaving} />
      </div>

      <fieldset className="rounded-xl border border-line p-4">
        <legend className="px-1 text-xs font-semibold uppercase tracking-[0.06em] text-muted">Charges</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Delivery charge (₹)"
            required
            inputMode="decimal"
            placeholder="e.g. 30"
            hint="0 means always free."
            value={charge}
            onChange={(e) => setCharge(e.target.value)}
            error={errors['deliveryChargePaise']}
            disabled={isSaving}
          />
          <TextField
            label="Free delivery from (₹)"
            inputMode="decimal"
            placeholder="Never"
            hint="Optional. Blank: always charged."
            value={freeAbove}
            onChange={(e) => setFreeAbove(e.target.value)}
            error={errors['freeDeliveryThresholdPaise']}
            disabled={isSaving}
          />
          <TextField
            label="Minimum order (₹)"
            inputMode="decimal"
            placeholder="None"
            hint="Optional. Blank: no minimum."
            value={minimum}
            onChange={(e) => setMinimum(e.target.value)}
            error={errors['minimumOrderPaise']}
            disabled={isSaving}
          />
        </div>
        {rules ? (
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-tint px-3 py-2 text-xs text-fg">
            <Icon name="info" className="mt-0.5 h-3.5 w-3.5 text-primary" />
            <span>{rules}</span>
          </p>
        ) : null}
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-4 py-3">
        <Switch label="Active" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} disabled={isSaving} />
        <span className="text-xs text-muted">Customers can only order for active areas.</span>
      </div>
      {area ? (
        <p className="text-xs text-muted">Changed charges apply to new orders. Orders already placed keep the charge they were given.</p>
      ) : null}
      <ModalActions>
        <Button onClick={onClose} disabled={isSaving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={isSaving}>
          {area ? 'Save changes' : 'Create area'}
        </Button>
      </ModalActions>
    </form>
  );
}
