'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CheckboxField, SelectField, TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { ASSIST_REASON_LABEL, OPEN_BOX_REASON_LABEL } from '@/constants/delivery';
import { CodeCheck, VerifiedNote } from '@/features/delivery/code-check';
import { assistReasons, goodsCheckInput } from '@/features/delivery/delivery-check-model';
import { confirmDeliveryByPhone, recordGoodsCheck, sendOrderDeliveryCode, verifyOrderDeliveryCode } from '@/services/api/admin-api';
import { ApiError, getErrorMessage } from '@/services/api/api-error';
import { formatDateTime } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

const RULE_TEXT = { REQUIRED: 'Code required', OPTIONAL: 'Code optional' };
const STATE_TEXT = {
  NOT_SENT: 'No code sent yet.',
  SENT: 'The code was sent. Waiting for the customer to read it out.',
  EXPIRED: 'The last code no longer works. A new one is needed.',
  LOCKED: 'Too many wrong codes. A new one is needed.',
};

/** The check at the customer's door: the delivery code and the open-box check, with the shop's help when needed. */
export function OrderHandoverCard({ order, onChanged }) {
  const [isAssisting, setIsAssisting] = useState(false);
  const { verification, history, verifiedBy, deliveredWithoutCode, openBoxPromised, openBoxOutcome, openBoxReason, canAssist } = order.handover;
  if (!verification && history.length === 0 && !openBoxPromised && !deliveredWithoutCode) return null;

  const isOpen = verification !== null && verification.state !== 'VERIFIED';
  const fromDetail = (detail) => detail.handover.verification;
  const helpText = canAssist ? 'Confirm the delivery with the customer by phone instead.' : 'Someone allowed to verify deliveries can confirm it with the customer by phone.';

  return (
    <Card title="Check at the door">
      <div className="space-y-3 text-sm">
        {verification ? (
          <>
            <Badge tone={verification.rule === 'REQUIRED' ? 'warning' : 'info'}>{RULE_TEXT[verification.rule]}</Badge>
            {verification.state === 'VERIFIED' ? (
              <VerifiedNote verification={verification} />
            ) : order.rider ? (
              <p className="text-fg">
                {verification.canSend ? STATE_TEXT[verification.state] : 'This order was placed without a DoorKart account, so no code can be sent.'}{' '}
                <span className="text-muted">{verification.canSend ? `${order.rider.name} sends and enters the code at the door.` : helpText}</span>
              </p>
            ) : (
              <CodeCheck
                verification={verification}
                send={() => sendOrderDeliveryCode(order.id).then(fromDetail)}
                verify={(code) => verifyOrderDeliveryCode(order.id, code).then(fromDetail)}
                refresh={async () => verification}
                onChange={() => onChanged()}
                shopHelp={helpText}
              />
            )}
            {isOpen && canAssist ? (
              <Button onClick={() => setIsAssisting(true)} className="gap-2">
                <Icon name="call" className="h-4 w-4" /> Confirm by phone
              </Button>
            ) : null}
          </>
        ) : null}

        {verifiedBy ? (
          <p className="flex items-start gap-2 text-success">
            <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" />
            {verifiedBy === 'CODE' ? 'Delivered with the customer’s code.' : 'Delivered after the shop confirmed it by phone.'}
          </p>
        ) : null}
        {deliveredWithoutCode ? <p className="text-warning">Delivered without a code. This was allowed because codes were optional.</p> : null}

        {openBoxPromised ? (
          <p className="text-fg">
            <span className="font-medium">Open-box delivery:</span>{' '}
            {openBoxOutcome === 'ACCEPTED'
              ? 'the customer looked at the items and accepted them.'
              : openBoxOutcome === 'REJECTED'
                ? `refused at the door (${(OPEN_BOX_REASON_LABEL[openBoxReason] ?? 'no reason').toLowerCase()}).`
                : 'the customer may look at the items before accepting them.'}
          </p>
        ) : null}

        <HandoverHistory history={history} />
      </div>
      <Modal open={isAssisting} onClose={() => setIsAssisting(false)} title="Confirm this delivery by phone?">
        <AssistForm order={order} onClose={() => setIsAssisting(false)} onChanged={onChanged} />
      </Modal>
    </Card>
  );
}

function historyText(entry) {
  if (entry.method === 'SHOP_ASSISTED') return `Confirmed by phone by ${entry.verifiedByName}: ${ASSIST_REASON_LABEL[entry.assistReason].toLowerCase()}`;
  if (entry.verifiedAt) return `Code checked by ${entry.verifiedByName}`;
  const wrong = entry.wrongTries > 0 ? `, ${entry.wrongTries} wrong ${entry.wrongTries === 1 ? 'try' : 'tries'}` : '';
  return `Code sent${entry.sentCount > 1 ? ` ${entry.sentCount} times` : ''}${entry.rider ? ` by ${entry.rider.name}` : ''}${wrong}`;
}

function HandoverHistory({ history }) {
  if (history.length === 0) return null;
  return (
    <ul className="space-y-1.5 border-t border-line pt-2 text-xs text-muted">
      {history.map((entry) => (
        <li key={entry.id}>
          <time dateTime={entry.createdAt} className="font-medium text-fg">{formatDateTime(entry.verifiedAt ?? entry.createdAt)}</time> · {historyText(entry)}
          {entry.assistNote ? <span className="block">“{entry.assistNote}”</span> : null}
          {entry.emailStatus === 'FAILED' ? <span className="block text-warning">The email could not be sent.</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Refreshes the order when the server says it moved on, and gives the message to show. */
function refusal(error, onChanged) {
  if (error instanceof ApiError && error.status === 409) onChanged();
  return getErrorMessage(error);
}

function AssistForm({ order, onClose, onChanged }) {
  const toast = useToast();
  const reasons = assistReasons(order.handover.verification, order.handover.history);
  const [spoke, setSpoke] = useState(false);
  const [reason, setReason] = useState(reasons[0] ?? '');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!spoke) return setError('Tick the box once you have spoken to the customer.');
    if (note.trim().length < 5) return setError('Say what the customer confirmed (at least 5 characters).');
    setBusy(true);
    setError(null);
    try {
      await confirmDeliveryByPhone(order.id, { spokeToCustomer: true, reason, note: note.trim() });
      toast.success(order.rider ? `Confirmed. ${order.rider.name} can finish the delivery now.` : 'Confirmed. The order can be marked delivered now.');
      onClose();
      onChanged();
    } catch (failure) {
      setError(refusal(failure, onChanged));
      setBusy(false);
    }
    return undefined;
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-fg">
        Call <strong>{order.customerName}</strong> on <a href={`tel:${order.customerPhone}`} className="font-semibold text-primary hover:underline">{order.customerPhone}</a>, the number saved with the order. Ask whether the goods of {order.orderNumber} are with them.
      </p>
      <p className="text-xs text-muted">This replaces only the code. The cash and the open-box check stay as they are. Your name, the reason and your note are saved in the security activity.</p>
      <SelectField label="Why not with the code?" value={reason} disabled={busy} onChange={(event) => setReason(event.target.value)}>
        {reasons.map((value) => <option key={value} value={value}>{ASSIST_REASON_LABEL[value]}</option>)}
      </SelectField>
      <TextArea label="What did the customer confirm? (required)" rows={2} maxLength={300} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
      <CheckboxField label="I spoke to the customer on the saved number" checked={spoke} disabled={busy} onChange={(event) => setSpoke(event.target.checked)} />
      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Not now</Button>
        <Button type="submit" variant="primary" loading={busy}>Confirm delivery</Button>
      </ModalActions>
    </form>
  );
}

/**
 * Refused open-box goods came back. Until someone says what is damaged, the order can neither go out again nor be
 * cancelled, and nothing goes back on sale.
 */
export function OrderGoodsCheck({ order, onChanged }) {
  const [isOpen, setIsOpen] = useState(false);
  if (!order.handover.goodsNeedChecking) return null;
  return (
    <Card title="Goods need checking">
      <div className="flex gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning"><Icon name="products" /></span>
        <div className="min-w-0 space-y-2 text-sm">
          <p className="text-fg">
            The customer refused these goods at the door ({(OPEN_BOX_REASON_LABEL[order.handover.openBoxReason] ?? 'no reason').toLowerCase()}). When they are back at the shop, check them and say what happens to the order.
          </p>
          <p className="text-xs text-muted">Until then the order cannot go out again{order.kind === 'REPLACEMENT' ? '' : ' or be cancelled'}, and its stock stays held.</p>
        </div>
      </div>
      <Button variant="primary" onClick={() => setIsOpen(true)} className="mt-3 w-full gap-2"><Icon name="check" className="h-4 w-4" /> Check the goods</Button>
      <Modal open={isOpen} onClose={() => setIsOpen(false)} title="What came back?" description={order.orderNumber}>
        <GoodsCheckForm order={order} onClose={() => setIsOpen(false)} onChanged={onChanged} />
      </Modal>
    </Card>
  );
}

const DECISIONS = [
  { value: 'KEEP', label: 'Keep the order', help: 'You will send it out again. Damaged items are replaced from your stock.' },
  { value: 'CANCEL', label: 'Cancel the order', help: 'Good items go back on sale. This cannot be undone.' },
];
/** A replacement is never cancelled here: what else could happen to it is decided on the original order. */
const REPLACEMENT_DECISIONS = [
  { value: 'KEEP', label: 'Send it out again', help: 'Damaged items are replaced from your stock.' },
  { value: 'WAIT_FOR_STOCK', label: 'Wait for new stock', help: 'Good items go back on sale. The customer is told that the replacement waits for stock.' },
];
const DONE = { KEEP: 'Goods checked. The order can go out again.', CANCEL: 'Goods checked and the order cancelled.', WAIT_FOR_STOCK: 'Goods checked. The replacement waits for stock.' };

function GoodsCheckForm({ order, onClose, onChanged }) {
  const toast = useToast();
  const goods = order.handover.goodsToCheck;
  const [damaged, setDamaged] = useState({});
  const [decision, setDecision] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const paid = order.amountPaidPaise ?? 0;

  const submit = async (event) => {
    event.preventDefault();
    if (decision === '') return setError('Choose what happens to the order.');
    const { items, problem } = goodsCheckInput(goods, damaged, decision);
    if (problem) return setError(problem);
    if (note.trim().length < 5) return setError('Say what you found (at least 5 characters).');
    setBusy(true);
    setError(null);
    try {
      await recordGoodsCheck(order.id, { decision, items, note: note.trim() });
      toast.success(DONE[decision]);
      onClose();
      onChanged();
    } catch (failure) {
      setError(refusal(failure, onChanged));
      setBusy(false);
    }
    return undefined;
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <ul className="divide-y divide-line rounded-xl border border-line">
        {goods.map((item) => (
          <li key={item.productId} className="flex flex-wrap items-end justify-between gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium text-fg">{item.name} <span className="text-muted">× {item.quantity}</span></p>
              <p className="text-xs text-muted">{item.sku} · {item.spareQuantity} others free in stock</p>
            </div>
            <TextField label="Damaged" inputMode="numeric" autoComplete="off" placeholder="0" fieldClassName="w-24" value={damaged[item.productId] ?? ''} disabled={busy}
              aria-label={`Damaged: ${item.name}`} onChange={(event) => setDamaged((current) => ({ ...current, [item.productId]: event.target.value }))} />
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Damaged items are written off and leave your stock. Leave a box empty when all of them are fine.</p>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-fg">What happens to the order?</legend>
        {(order.kind === 'REPLACEMENT' ? REPLACEMENT_DECISIONS : DECISIONS).map((choice) => (
          <label key={choice.value} className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-2.5 text-sm hover:border-primary">
            <input type="radio" name="goods-decision" className="mt-0.5" checked={decision === choice.value} disabled={busy} onChange={() => setDecision(choice.value)} />
            <span>
              <span className="font-medium text-fg">{choice.label}</span>
              <span className="block text-xs text-muted">{choice.help}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {decision === 'CANCEL' && paid > 0 ? (
        <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">{formatCurrency(paid)} was already paid. Refund it in the Payments card first; then you can cancel.</p>
      ) : null}
      <TextArea label="What did you find? (required)" rows={2} maxLength={300} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Not now</Button>
        <Button type="submit" variant={decision === 'CANCEL' ? 'danger' : 'primary'} loading={busy}>{decision === 'CANCEL' ? 'Save and cancel order' : 'Save'}</Button>
      </ModalActions>
    </form>
  );
}
