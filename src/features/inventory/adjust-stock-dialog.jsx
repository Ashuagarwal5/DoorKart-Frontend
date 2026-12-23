'use client';

import { useState } from 'react';

import { ProductThumb } from '@/components/products/product-thumb';
import { Button } from '@/components/ui/button';
import { FieldShell, TextArea, controlClass } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { waitingNote } from '@/features/inventory/waiting-note';
import { adjustInventory } from '@/services/api/admin-api';
import { ApiError, describeApiError } from '@/services/api/api-error';
import { cn } from '@/utils/cn';

const MAX_UNITS = 1_000_000;
const QUICK_CHANGES = [-1, 5, 10, 25, 50];
const REASONS = ['New shipment received', 'Damaged or lost stock', 'Stock count correction'];
const CHIP = 'min-h-8 rounded-full border border-line px-3 text-xs font-semibold text-muted transition-colors hover:border-primary/40 hover:bg-primary-soft/40 hover:text-primary disabled:opacity-50';

/** `preset` ({ delta, note }) opens the form already filled in, as the Restock button does. */
export function AdjustStockDialog({ product, preset = null, onClose, onAdjusted }) {
  return (
    <Modal open={product !== null} onClose={onClose} title="Adjust stock" description="Every change is recorded with its reason.">
      {product ? <AdjustStockForm product={product} preset={preset} onClose={onClose} onAdjusted={onAdjusted} /> : null}
    </Modal>
  );
}

/** "+10", "10" and "-2" are all fine. Returns null for anything else, including zero. */
function parseDelta(text) {
  const trimmed = text.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) {
    return null;
  }
  const delta = Number(trimmed);
  return delta !== 0 && Math.abs(delta) <= MAX_UNITS ? delta : null;
}

const signed = (value) => (value > 0 ? `+${value}` : String(value));

/** One balance, with what it will become once a valid change is typed. */
function Balance({ label, current, next = null }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 flex items-center justify-center gap-1 text-lg font-bold tabular-nums text-fg">
        {current}
        {next === null ? null : (
          <>
            <Icon name="arrowRight" className="h-3.5 w-3.5 text-muted" />
            <span className="sr-only">will become</span>
            <span className={next < 0 ? 'text-danger' : 'text-primary'}>{next}</span>
          </>
        )}
      </dd>
    </div>
  );
}

function AdjustStockForm({ product, preset, onClose, onAdjusted }) {
  const toast = useToast();
  const [deltaText, setDeltaText] = useState(preset?.delta ?? '');
  const [note, setNote] = useState(preset?.note ?? '');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const delta = parseDelta(deltaText);
  const waiting = waitingNote(product, delta);

  /** The − and + buttons move the change by one unit. */
  const step = (amount) => {
    const current = /^[+-]?\d+$/.test(deltaText.trim()) ? Number(deltaText) : 0;
    setDeltaText(signed(current + amount));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }

    const found = {};
    if (delta === null) found.quantityDelta = 'Enter a whole number, like 10 or -2. It cannot be zero.';
    if (note.trim() === '') found.note = 'Say why the stock is changing.';
    setErrors(found);
    setFormError(null);
    if (delta === null || found.note) {
      return;
    }

    setIsSaving(true);
    try {
      await adjustInventory(product.id, { quantityDelta: delta, note: note.trim() });
      toast.success(`Stock adjusted by ${signed(delta)} for ${product.name}.`);
      onAdjusted();
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'VALIDATION_ERROR' && Object.keys(error.fieldErrors).length > 0) {
        setErrors({ quantityDelta: error.fieldErrors['quantityDelta'], note: error.fieldErrors['note'] });
      } else {
        // For example: the server refusing to take stock below what open orders have reserved.
        setFormError(describeApiError(error instanceof ApiError ? error : new ApiError('SERVER_ERROR', 'Something went wrong.')));
      }
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="flex items-center gap-3">
        <ProductThumb url={product.images?.find((media) => media.mediaType === 'IMAGE')?.url} alt="" className="h-12 w-12 rounded-lg" />
        <div className="min-w-0">
          <p className="break-words font-semibold text-fg">{product.name}</p>
          <p className="truncate font-mono text-xs text-muted">{product.sku}</p>
        </div>
      </div>

      <dl aria-live="polite" className="grid grid-cols-3 gap-3 rounded-xl border border-line bg-bg p-3 text-center">
        <Balance label="On hand" current={product.stockQuantity} next={delta === null ? null : product.stockQuantity + delta} />
        <Balance label="Reserved" current={product.reservedQuantity} />
        <Balance label="Available" current={product.availableQuantity} next={delta === null ? null : product.availableQuantity + delta} />
      </dl>

      {formError ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      ) : null}

      <div className="space-y-2">
        <FieldShell
          label="Change in stock"
          required
          error={errors.quantityDelta}
          hint={delta === null ? 'Use + to add stock and - to remove it.' : `Stock on hand will become ${product.stockQuantity + delta}.`}>
          {({ id, describedBy }) => (
            <div className="flex gap-2">
              <Button aria-label="One unit fewer" size="icon" disabled={isSaving} onClick={() => step(-1)}>
                <Icon name="minus" />
              </Button>
              <input
                id={id}
                required
                autoFocus
                inputMode="numeric"
                placeholder="+10 or -2"
                value={deltaText}
                onChange={(event) => setDeltaText(event.target.value)}
                aria-invalid={errors.quantityDelta ? true : undefined}
                aria-describedby={describedBy}
                disabled={isSaving}
                className={cn(controlClass(errors.quantityDelta), 'min-h-10 min-w-0 text-center text-lg font-semibold tabular-nums')}
              />
              <Button aria-label="One unit more" size="icon" disabled={isSaving} onClick={() => step(1)}>
                <Icon name="plus" />
              </Button>
            </div>
          )}
        </FieldShell>
        <div role="group" aria-label="Quick amounts" className="flex flex-wrap gap-2">
          {QUICK_CHANGES.map((amount) => (
            <button key={amount} type="button" disabled={isSaving} onClick={() => setDeltaText(signed(amount))} className={CHIP}>
              {signed(amount)}
            </button>
          ))}
        </div>
      </div>

      {delta !== null && delta < 0 ? (
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
          This removes stock. The server will refuse it if it would leave fewer units than open orders have reserved.
        </p>
      ) : null}

      {waiting ? (
        <p role="status" className="flex items-start gap-2 rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
          <Icon name="bell" className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {waiting}
        </p>
      ) : null}

      <div className="space-y-2">
        <TextArea
          label="Reason"
          required
          rows={2}
          maxLength={500}
          placeholder="New shipment received, damaged stock correction…"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          error={errors.note}
          disabled={isSaving}
        />
        <div role="group" aria-label="Common reasons" className="flex flex-wrap gap-2">
          {REASONS.map((reason) => (
            <button key={reason} type="button" disabled={isSaving} onClick={() => setNote(reason)} className={CHIP}>
              {reason}
            </button>
          ))}
        </div>
      </div>

      <ModalActions>
        <Button onClick={onClose} disabled={isSaving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={isSaving}>
          Adjust stock
        </Button>
      </ModalActions>
    </form>
  );
}
