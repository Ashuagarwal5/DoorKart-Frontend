'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { TextArea, TextField } from '@/components/ui/field';
import { Modal, ModalActions } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { getErrorMessage } from '@/services/api/api-error';
import { recordCorrection, recordHandover } from '@/services/api/riders-api';
import { cn } from '@/utils/cn';
import { formatCurrency, MAX_PAISE, paiseToRupeeInput, parseRupeesToPaise } from '@/utils/money';
import { randomId } from '@/utils/random-id';

/** Cash a rider hands to the shop. The server refuses more than they hold; the default is all of it. */
export function HandoverDialog({ rider, open, onClose, onDone }) {
  return (
    <Modal open={open} onClose={onClose} title={`Cash from ${rider?.name ?? 'rider'}`} description={rider ? `Holding ${formatCurrency(rider.cashInHandPaise)} now` : undefined}>
      {rider ? <HandoverForm rider={rider} onClose={onClose} onDone={onDone} /> : null}
    </Modal>
  );
}

function HandoverForm({ rider, onClose, onDone }) {
  const toast = useToast();
  const held = Math.max(0, rider.cashInHandPaise);
  const [amount, setAmount] = useState(() => (held > 0 ? paiseToRupeeInput(held) : ''));
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // One retry key while this dialog is open: a double click or a retry records the handover once.
  const [requestId] = useState(randomId);

  const submit = async (event) => {
    event.preventDefault();
    const paise = parseRupeesToPaise(amount);
    if (paise === null || paise <= 0) {
      setError('Enter the amount counted, like 1250 or 1249.50.');
      return;
    }
    if (paise > held) {
      setError(`${rider.name} holds ${formatCurrency(held)}. Count again, or ask a super admin to correct the balance first.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await recordHandover(rider.id, { requestId, amountPaise: paise, ...(note.trim() ? { note: note.trim() } : {}) });
      toast.success(`${formatCurrency(paise)} received from ${rider.name}. ${result.cashInHandPaise === 0 ? 'Nothing left with them.' : `${formatCurrency(result.cashInHandPaise)} still with them.`}`);
      onClose();
      onDone();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-muted">Count the cash first. Record what you actually received; anything left stays with the rider.</p>
      <TextField label="Amount received (₹)" required inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value)} />
      <TextArea label="Note (optional)" rows={2} maxLength={300} placeholder="e.g. Evening handover at the counter" value={note} onChange={(event) => setNote(event.target.value)} />
      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Not now</Button>
        <Button type="submit" variant="primary" loading={busy} disabled={held === 0}>Record handover</Button>
      </ModalActions>
    </form>
  );
}

/**
 * Super admins only (the server enforces it): fixes a rider's balance when the counted cash does not match.
 * Nothing is edited; a correction is a new entry with its reason, in either direction.
 */
export function CorrectionDialog({ rider, open, onClose, onDone }) {
  return (
    <Modal open={open} onClose={onClose} title={`Correct ${rider?.name ?? 'rider'}'s cash`} description={rider ? `Recorded now: ${formatCurrency(rider.cashInHandPaise)}` : undefined}>
      {rider ? <CorrectionForm rider={rider} onClose={onClose} onDone={onDone} /> : null}
    </Modal>
  );
}

function CorrectionForm({ rider, onClose, onDone }) {
  const toast = useToast();
  const [direction, setDirection] = useState('less');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(randomId);

  const submit = async (event) => {
    event.preventDefault();
    const paise = parseRupeesToPaise(amount);
    if (paise === null || paise <= 0 || paise > MAX_PAISE) {
      setError('Enter the difference in rupees, like 50 or 49.50.');
      return;
    }
    if (reason.trim().length < 5) {
      setError('Say why the balance is wrong (at least 5 characters).');
      return;
    }
    const signed = direction === 'more' ? paise : -paise;
    setBusy(true);
    setError(null);
    try {
      const result = await recordCorrection(rider.id, { requestId, amountPaise: signed, reason: reason.trim() });
      toast.success(`Corrected. ${rider.name} now holds ${formatCurrency(result.cashInHandPaise)}.`);
      onClose();
      onDone();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setBusy(false);
    }
  };

  const choices = [
    { value: 'less', label: 'They hold less', hint: 'e.g. counted short' },
    { value: 'more', label: 'They hold more', hint: 'e.g. a float given' },
  ];
  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-fg">Compared with what is recorded, the rider…</legend>
        <div className="grid grid-cols-2 gap-2">
          {choices.map((choice) => (
            <label key={choice.value} className={cn('flex cursor-pointer flex-col rounded-xl border px-3 py-2 text-sm', direction === choice.value ? 'border-primary bg-primary-soft' : 'border-line hover:bg-bg')}>
              <span className="flex items-center gap-2 font-semibold text-fg">
                <input type="radio" name="direction" value={choice.value} checked={direction === choice.value} onChange={() => setDirection(choice.value)} className="accent-primary" />
                {choice.label}
              </span>
              <span className="pl-6 text-xs text-muted">{choice.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <TextField label="By how much (₹)" required inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value)} />
      <TextArea label="Reason (required)" required rows={2} minLength={5} maxLength={300} placeholder="e.g. Counted ₹50 short at the evening handover" value={reason} onChange={(event) => setReason(event.target.value)} />
      <p className="text-xs text-muted">The correction is kept permanently, with your name and reason. It cannot be edited or deleted.</p>
      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Not now</Button>
        <Button type="submit" variant="danger" loading={busy}>Save correction</Button>
      </ModalActions>
    </form>
  );
}
