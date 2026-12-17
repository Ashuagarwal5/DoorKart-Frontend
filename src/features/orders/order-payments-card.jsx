'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dropdown } from '@/components/ui/dropdown';
import { TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { PaymentStatusBadge } from '@/components/ui/status-badge';
import { useToast } from '@/components/ui/toast';
import { PAYMENT_KIND_LABEL, PAYMENT_METHOD_LABEL, PAYMENT_METHODS } from '@/constants/payments';
import { useAdmin } from '@/features/auth/auth-context';
import { UndoCashAction } from '@/features/orders/order-actions';
import { useApiQuery } from '@/hooks/use-api-query';
import { refundAdvance, receivePayment, reversePayment } from '@/services/api/admin-api';
import { ApiError, getErrorMessage } from '@/services/api/api-error';
import { fetchRiders } from '@/services/api/riders-api';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';
import { formatCurrency, MAX_PAISE, paiseToRupeeInput, parseRupeesToPaise } from '@/utils/money';
import { randomId } from '@/utils/random-id';

const SHOP = 'shop';
/** Statuses in which no money can be taken (the server refuses it too). */
const NO_PAYMENTS = ['CANCELLED', 'DELIVERY_FAILED'];
const METHOD_OPTIONS = PAYMENT_METHODS.map((method) => ({ value: method, label: PAYMENT_METHOD_LABEL[method] }));

/**
 * Every rupee for this order: what was received and how, what went back before delivery, and corrections.
 * Prepaid, part-paid and cash-on-delivery orders all use the same list; the server keeps the totals.
 */
export function OrderPaymentsCard({ order, onChanged }) {
  const admin = useAdmin();
  const [dialog, setDialog] = useState(null);
  const [reversing, setReversing] = useState(null);
  const toast = useToast();
  const payments = order.payments ?? [];
  const paid = order.amountPaidPaise ?? 0;
  const due = order.amountDuePaise ?? order.grandTotalPaise - paid;
  const canReceive = due > 0 && !NO_PAYMENTS.includes(order.orderStatus);
  const canRefundAdvance = paid > 0 && !['DELIVERED', 'CANCELLED'].includes(order.orderStatus);

  return (
    <Card title="Payments">
      <div className="mb-4 rounded-xl bg-bg px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">{due > 0 ? 'Still due' : 'Order total'}</p>
            <p className={cn('text-2xl font-bold tabular-nums', due > 0 && order.orderStatus !== 'CANCELLED' ? 'text-warning' : 'text-fg')}>
              {formatCurrency(due > 0 ? due : order.grandTotalPaise)}
            </p>
          </div>
          <PaymentStatusBadge status={order.paymentStatus} />
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
          <div><dt className="text-muted">Order total</dt><dd className="font-semibold tabular-nums text-fg">{formatCurrency(order.grandTotalPaise)}</dd></div>
          <div><dt className="text-muted">Paid so far</dt><dd className="font-semibold tabular-nums text-fg">{formatCurrency(paid)}</dd></div>
        </dl>
      </div>

      {payments.length === 0 ? (
        <p className="text-sm text-muted">
          {order.orderStatus === 'CANCELLED' ? 'No money was taken for this order.' : 'Nothing paid yet. Cash on delivery unless the customer pays ahead.'}
        </p>
      ) : (
        <ol className="space-y-3">
          {payments.map((entry) => (
            <PaymentEntry key={entry.id} entry={entry} onReverse={admin.role === 'SUPER_ADMIN' && entry.kind === 'RECEIVED' && !entry.reversed ? () => setReversing({ entry, requestId: randomId() }) : null} />
          ))}
        </ol>
      )}

      {NO_PAYMENTS.includes(order.orderStatus) && due > 0 && order.orderStatus !== 'CANCELLED' ? (
        <p className="mt-3 text-xs text-muted">Payments can be recorded again once the order goes out again.</p>
      ) : null}

      {canReceive || canRefundAdvance ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {canReceive ? (
            <Button variant="primary" className="gap-1.5" onClick={() => setDialog('receive')}>
              <Icon name="plus" className="h-4 w-4" /> Record payment
            </Button>
          ) : null}
          {canRefundAdvance ? (
            <Button className="gap-1.5" onClick={() => setDialog('refund')}>
              <Icon name="returns" className="h-4 w-4" /> Refund advance
            </Button>
          ) : null}
        </div>
      ) : null}

      {order.paymentStatus === 'COLLECTED' ? (
        <div className="mt-4">
          <UndoCashAction order={order} onChanged={onChanged} />
        </div>
      ) : null}

      <Modal open={dialog === 'receive'} onClose={() => setDialog(null)} title="Record a payment" description={`${order.orderNumber} · ${formatCurrency(due)} due`}>
        <ReceiveForm order={order} due={due} onClose={() => setDialog(null)} onDone={onChanged} />
      </Modal>
      <Modal open={dialog === 'refund'} onClose={() => setDialog(null)} title="Refund the advance" description={`${order.orderNumber} · ${formatCurrency(paid)} paid so far`}>
        <RefundForm order={order} paid={paid} onClose={() => setDialog(null)} onDone={onChanged} />
      </Modal>
      <ConfirmDialog
        open={reversing !== null}
        title="Reverse this payment?"
        tone="danger"
        confirmLabel="Reverse payment"
        noteLabel="Why is it wrong? (required)"
        minNoteLength={5}
        onClose={() => setReversing(null)}
        onConfirm={async (reason) => {
          try {
            await reversePayment(order.id, reversing.entry.id, { requestId: reversing.requestId, reason });
          } catch (error) {
            if (error instanceof ApiError && error.status === 409) onChanged();
            throw error;
          }
          toast.success('Payment reversed.');
          onChanged();
        }}>
        {reversing ? (
          <>
            <p>
              The {formatCurrency(reversing.entry.amountPaise)} {PAYMENT_METHOD_LABEL[reversing.entry.method]} payment is cancelled with a
              correcting entry. Nothing is deleted: both stay in the list.
            </p>
            {reversing.entry.collectedByRider ? <p>It is also taken off the cash {reversing.entry.collectedByRider.name} holds.</p> : null}
          </>
        ) : null}
      </ConfirmDialog>
    </Card>
  );
}

function PaymentEntry({ entry, onReverse }) {
  const incoming = entry.kind === 'RECEIVED';
  return (
    <li className="flex gap-3">
      <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', incoming ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning')}>
        <Icon name={incoming ? 'rupee' : 'returns'} className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="text-sm font-semibold text-fg">
            {PAYMENT_KIND_LABEL[entry.kind]} · {PAYMENT_METHOD_LABEL[entry.method]}
            {entry.reversed ? <span className="ml-2 align-middle"><Badge tone="neutral">Reversed</Badge></span> : null}
          </p>
          <p className={cn('text-sm font-bold tabular-nums', incoming ? 'text-fg' : 'text-warning', entry.reversed && 'line-through opacity-60')}>
            {incoming ? '' : '−'}{formatCurrency(entry.amountPaise)}
          </p>
        </div>
        <p className="text-[11px] text-muted">
          {formatDateTime(entry.happenedAt)} · {entry.collectedByRider ? `taken by ${entry.collectedByRider.name}, ` : ''}recorded by {entry.recordedByName}
        </p>
        {entry.reference ? <p className="text-xs text-muted">Ref: <span className="font-mono">{entry.reference}</span></p> : null}
        {entry.note ? <p className="text-xs text-muted">{entry.note}</p> : null}
        {onReverse ? (
          <button type="button" onClick={onReverse} className="mt-1 text-xs font-semibold text-muted hover:text-danger hover:underline">
            Recorded by mistake? Reverse
          </button>
        ) : null}
      </div>
    </li>
  );
}

/** Rupees typed by the admin, checked against a ceiling. Returns paise, or an error message. */
function readAmount(text, ceiling, what) {
  const paise = parseRupeesToPaise(text);
  if (paise === null || paise <= 0) return { error: 'Enter an amount in rupees, like 250 or 249.50.' };
  if (paise > Math.min(ceiling, MAX_PAISE)) return { error: `${what} cannot be more than ${formatCurrency(ceiling)}.` };
  return { paise };
}

function ReceiveForm({ order, due, onClose, onDone }) {
  const toast = useToast();
  const riders = useApiQuery('riders', fetchRiders);
  // The rider who has the order took the cash, once it is on its way or delivered; otherwise the shop did.
  const riderLikely = order.rider && order.rider.isActive !== false && ['OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.orderStatus);
  const [amount, setAmount] = useState(() => paiseToRupeeInput(due));
  const [method, setMethod] = useState('CASH');
  const [collector, setCollector] = useState(riderLikely ? order.rider.id : SHOP);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // One retry key for this form: a double click or a retry after a lost answer records the payment once.
  const [requestId] = useState(randomId);

  const active = (riders.data ?? []).filter((rider) => rider.isActive);
  const collectorOptions = [
    { value: SHOP, label: 'The shop (at the counter)' },
    ...active.map((rider) => ({ value: rider.id, label: `${rider.name} (rider)` })),
  ];

  const submit = async (event) => {
    event.preventDefault();
    const read = readAmount(amount, due, 'The payment');
    if (read.error) {
      setError(read.error);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await receivePayment(order.id, {
        requestId,
        amountPaise: read.paise,
        method,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(method === 'CASH' && collector !== SHOP ? { collectedByRiderId: collector } : {}),
      });
      toast.success(`${formatCurrency(read.paise)} recorded.`);
      onClose();
      onDone();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <TextField label="Amount (₹)" required inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value)} hint={`Up to ${formatCurrency(due)}. Less is fine: the rest stays due.`} />
      <Dropdown label="How was it paid?" value={method} options={METHOD_OPTIONS} onChange={setMethod} />
      {method === 'CASH' ? (
        <Dropdown label="Who took the cash?" value={collector} options={collectorOptions} onChange={setCollector} />
      ) : (
        <TextField label="Reference (optional)" maxLength={100} placeholder="UPI or bank transaction ID" value={reference} onChange={(event) => setReference(event.target.value)} />
      )}
      {method === 'CASH' && collector !== SHOP ? (
        <p className="rounded-lg bg-bg px-3 py-2 text-xs text-muted">It counts as cash this rider holds until they hand it to the shop.</p>
      ) : null}
      <TextArea label="Note (optional)" rows={2} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Not now</Button>
        <Button type="submit" variant="primary" loading={busy}>Record payment</Button>
      </ModalActions>
    </form>
  );
}

function RefundForm({ order, paid, onClose, onDone }) {
  const toast = useToast();
  const [amount, setAmount] = useState(() => paiseToRupeeInput(paid));
  const [method, setMethod] = useState('CASH');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(randomId);

  const submit = async (event) => {
    event.preventDefault();
    const read = readAmount(amount, paid, 'The refund');
    if (read.error) {
      setError(read.error);
      return;
    }
    if (reason.trim().length < 5) {
      setError('Say why the money goes back (at least 5 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await refundAdvance(order.id, { requestId, amountPaise: read.paise, method, reason: reason.trim(), ...(reference.trim() ? { reference: reference.trim() } : {}) });
      toast.success(`${formatCurrency(read.paise)} refunded.`);
      onClose();
      onDone();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-muted">For money paid ahead, before delivery: for example before cancelling. A delivered order is refunded through a return case instead.</p>
      <TextField label="Amount to give back (₹)" required inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value)} />
      <Dropdown label="How is it given back?" value={method} options={METHOD_OPTIONS} onChange={setMethod} />
      {method === 'CASH' ? null : (
        <TextField label="Reference (optional)" maxLength={100} placeholder="UPI or bank transaction ID" value={reference} onChange={(event) => setReference(event.target.value)} />
      )}
      <TextArea label="Reason (required)" required rows={2} minLength={5} maxLength={300} placeholder="e.g. Customer cancelled before dispatch" value={reason} onChange={(event) => setReason(event.target.value)} />
      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Not now</Button>
        <Button type="submit" variant="primary" loading={busy}>Refund</Button>
      </ModalActions>
    </form>
  );
}
