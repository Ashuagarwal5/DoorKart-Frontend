'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckboxField, TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { CardsSkeleton, EmptyState, QueryView } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { OPEN_BOX_REASONS } from '@/constants/delivery';
import { CASH_ENTRY_LABEL } from '@/constants/payments';
import { useAdmin } from '@/features/auth/auth-context';
import { CodeCheck, VerifiedNote } from '@/features/delivery/code-check';
import { useApiQuery } from '@/hooks/use-api-query';
import { ApiError, getErrorMessage } from '@/services/api/api-error';
import {
  fetchDeliveryCode, fetchMyLedger, fetchRiderToday, markCollected, markDelivered, markDeliveryFailed, markPickedUp, markPickupMissed, markSwapped, sendDeliveryCode, startDelivery, verifyDeliveryCode,
} from '@/services/api/riders-api';
import { landmarkText, mapsLink } from '@/utils/address';
import { cn } from '@/utils/cn';
import { formatDate, formatDateTime } from '@/utils/date';
import { formatCurrency, paiseToRupeeInput, parseRupeesToPaise } from '@/utils/money';
import { randomId } from '@/utils/random-id';

const STATUS_TEXT = { PLACED: 'New', CONFIRMED: 'Confirmed', PACKED: 'Packed', OUT_FOR_DELIVERY: 'Out for delivery' };
const STATUS_TONE = { PLACED: 'warning', CONFIRMED: 'info', PACKED: 'info', OUT_FOR_DELIVERY: 'success' };
const FAILED_REASONS = ['Customer not at home', 'Phone not answered', 'Address not found', 'Customer refused the order'];
const SWAP_FAILED_REASONS = ['Customer did not hand over the faulty item', ...FAILED_REASONS];
/** Why only the faulty item changed hands. `openBox`: what the shop is told when the new item was an open-box one. */
const COLLECTED_REASONS = [
  { text: 'The new item is faulty too', openBox: 'DAMAGED' },
  { text: 'Customer did not accept the new item', openBox: 'REFUSED' },
  { text: 'The new item was not with me' },
];
const MISSED_REASONS = ['Customer not at home', 'Phone not answered', 'Goods not ready', 'Customer changed their mind'];

/** The task changed after this page loaded it (moved, sent out again, paid...): the action was not done. */
const isTaskChanged = (error) => error instanceof ApiError && error.code === 'TASK_CHANGED';
const TASK_CHANGED_MESSAGE = 'This changed since the page loaded, so nothing was recorded. The list has been refreshed: check it and try again.';

const addressLine = (place) =>
  [place.addressLine1, place.addressLine2, landmarkText(place.landmark), place.area, `${place.city} - ${place.pincode}`].filter(Boolean).join(', ');

/**
 * A rider's own work, made for a phone: each delivery and pickup with who, where, what and how much, and the
 * buttons to record it as it happens. Only their own tasks ever reach this page (the server scopes every list
 * and action to the signed-in rider).
 */
export function MyDayPage() {
  const admin = useAdmin();
  const query = useApiQuery('rider-today', fetchRiderToday);
  const [ledgerKey, setLedgerKey] = useState(0);
  const refresh = () => {
    query.reload();
    setLedgerKey((key) => key + 1);
  };
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-fg">My day</h1>
          <p className="text-sm text-muted">Hi {admin.name.split(' ')[0]}. These are the deliveries and pickups the shop gave you.</p>
        </div>
        <Tooltip label="Refresh">
          <button type="button" aria-label="Refresh my day" onClick={refresh} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:bg-bg hover:text-fg">
            <Icon name="refresh" className={cn('h-4 w-4', query.isRefreshing && 'animate-spin')} />
          </button>
        </Tooltip>
      </div>
      <QueryView query={query} skeleton={<CardsSkeleton count={3} />}>
        {(data) => <DayBody data={data} onChanged={refresh} />}
      </QueryView>
      <MyCash key={ledgerKey} />
    </div>
  );
}

function DayBody({ data, onChanged }) {
  const [dialog, setDialog] = useState(null);
  const toCollect = data.deliveries.reduce((sum, row) => sum + row.amountDuePaise, 0);
  const toHandBack = data.pickups.reduce((sum, row) => sum + row.refundAtDoorPaise, 0);
  const close = () => setDialog(null);
  const atDoor = dialog?.kind === 'delivered' || dialog?.kind === 'refused';
  const swapping = dialog?.kind !== undefined && isSwap(dialog.row);
  // A code may have been sent or checked meanwhile, so the list is read again. The window can report its closing late,
  // when the next one is already open: that report must not close the next one.
  const closeDelivered = () => {
    if (!atDoor) return;
    close();
    onChanged();
  };
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Figure label="Cash with you" value={formatCurrency(data.cashInHandPaise ?? 0)} tone={(data.cashInHandPaise ?? 0) > 0 ? 'text-warning' : 'text-fg'} />
        <Figure label="Cash to collect" value={formatCurrency(toCollect)} tone="text-primary" />
        <Figure label="Deliveries" value={data.deliveries.length} />
        <Figure label="Pickups" value={data.pickups.length} />
      </dl>
      {toHandBack > 0 ? (
        <p className="rounded-xl bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">Keep {formatCurrency(toHandBack)} ready: it is handed back to customers at pickups today.</p>
      ) : null}

      {data.deliveries.length === 0 && data.pickups.length === 0 ? (
        <EmptyState icon="delivery" title="Nothing for you right now" message="When the shop gives you a delivery or a pickup, it appears here. Tap the refresh button to check again." />
      ) : (
        <p className="flex items-start gap-2 rounded-xl bg-bg px-3 py-2 text-xs text-muted">
          <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Record each delivery and pickup here as soon as it is done. Cash you collect stays with you until you hand it in at the shop.
        </p>
      )}

      {data.deliveries.length > 0 ? (
        <section aria-labelledby="deliveries-title" className="space-y-2">
          <h2 id="deliveries-title" className="text-sm font-semibold text-fg">Deliveries ({data.deliveries.length})</h2>
          {data.deliveries.map((row) => (
            <article key={row.id} className="rounded-2xl border border-line bg-surface p-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-sm font-semibold text-primary">{row.orderNumber}</p>
                <span className="flex flex-wrap gap-1">
                  {row.replacement ? <Badge tone="primary">{isSwap(row) ? 'Swap' : 'Replacement'}</Badge> : null}
                  <Badge tone={STATUS_TONE[row.orderStatus]}>{STATUS_TEXT[row.orderStatus]}</Badge>
                </span>
              </div>
              {row.replacement ? <p className="text-xs text-muted">Replaces an item of order {row.replacement.originalOrderNumber}</p> : null}
              <Place place={row} name={row.customerName} phone={row.customerPhone} />
              {isSwap(row) ? (
                <>
                  <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">Collect the faulty item</h3>
                  <CollectList items={row.replacement.collect} className="mt-1" />
                </>
              ) : null}
              {row.replacement ? <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">Hand over</h3> : null}
              <ul className={cn('space-y-0.5 text-sm text-fg', row.replacement ? 'mt-1' : 'mt-2')}>
                {row.items.map((item) => (
                  <li key={`${item.productName}-${item.packLabel ?? ''}`}>
                    {item.productName}{item.packLabel ? <span className="text-muted"> · {item.packLabel}</span> : null} <span className="text-muted">× {item.quantity}</span>
                    {item.openBox ? <span className="ml-1.5 rounded bg-primary-soft px-1.5 py-0.5 text-[11px] font-medium text-primary">Open-box</span> : null}
                  </li>
                ))}
              </ul>
              <DoorSteps row={row} />
              <p className={cn('mt-3 rounded-xl px-3 py-2 text-sm font-semibold', row.amountDuePaise > 0 ? 'bg-primary-soft text-primary' : 'bg-success-soft text-success')}>
                {row.amountDuePaise > 0
                  ? `Collect ${formatCurrency(row.amountDuePaise)}${row.amountDuePaise < row.totalPaise ? ` (of ${formatCurrency(row.totalPaise)}, part already paid)` : ''}`
                  : row.replacement ? 'Replacement: no cash to collect.' : 'Already paid in full. Collect nothing.'}
              </p>
              {row.cashRisk && row.amountDuePaise > 0 ? (
                <p className="mt-2 flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-sm font-semibold text-danger">
                  <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" /> Cash risk: collect the cash before handing over the goods.
                </p>
              ) : null}
              <DeliveryActions row={row} onOpen={setDialog} onChanged={onChanged} />
            </article>
          ))}
        </section>
      ) : null}

      {data.pickups.length > 0 ? (
        <section aria-labelledby="pickups-title" className="space-y-2">
          <h2 id="pickups-title" className="text-sm font-semibold text-fg">Pickups ({data.pickups.length})</h2>
          {data.pickups.map((row) => (
            <article key={row.id} className="rounded-2xl border border-line bg-surface p-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-fg">
                  Return <span className="font-mono text-primary">{row.reference}</span>
                  <span className="text-muted"> · order {row.order.orderNumber}</span>
                </p>
                <Badge tone="info">{row.pickupScheduledFor ? `${formatDate(row.pickupScheduledFor)}${row.pickupSlot ? `, ${row.pickupSlot}` : ''}` : 'No day set'}</Badge>
              </div>
              <Place place={row.order} name={row.order.customerName} phone={row.order.customerPhone} />
              <ul className="mt-2 space-y-0.5 text-sm text-fg">
                {row.items.map((item) => (
                  <li key={`${item.productName}-${item.packLabel ?? ''}`}>
                    Collect {item.productName}{item.packLabel ? <span className="text-muted"> · {item.packLabel}</span> : null} <span className="text-muted">× {item.quantity}</span>
                  </li>
                ))}
              </ul>
              {row.refundAtDoorPaise > 0 ? (
                <p className="mt-3 rounded-xl bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">
                  Hand back {formatCurrency(row.refundAtDoorPaise)} in cash after checking the goods.
                </p>
              ) : null}
              {row.goodsStage === 'PICKUP_SCHEDULED' ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button variant="primary" className="min-h-11 gap-1.5" onClick={() => setDialog({ kind: 'picked', row })}>
                    <Icon name="check" className="h-4 w-4" /> Picked up
                  </Button>
                  <Button className="min-h-11 gap-1.5 !text-danger" onClick={() => setDialog({ kind: 'missed', row })}>
                    <Icon name="alert" className="h-4 w-4" /> Couldn&apos;t pick up
                  </Button>
                </div>
              ) : (
                <p className="mt-3 text-xs text-muted">The shop will set a day for this pickup.</p>
              )}
            </article>
          ))}
        </section>
      ) : null}

      {/* One window for both, as a refusal can follow from "Delivered": a window closing late would close the next one too. */}
      <Modal open={atDoor} onClose={closeDelivered} title={dialog?.kind === 'refused' ? 'Open-box items refused' : swapping ? 'Swap completed?' : 'Delivered?'} description={atDoor ? `${dialog.row.orderNumber} · ${dialog.row.customerName}` : undefined}>
        {dialog?.kind === 'delivered' ? <DeliveredForm row={dialog.row} onClose={close} onCancel={closeDelivered} onDone={onChanged} onRefused={() => setDialog({ kind: 'refused', row: dialog.row })} /> : null}
        {dialog?.kind === 'refused' ? <RefusedForm row={dialog.row} onClose={close} onDone={onChanged} /> : null}
      </Modal>
      <Modal open={dialog?.kind === 'failed'} onClose={close} title="Couldn't deliver" description={dialog?.kind === 'failed' ? `${dialog.row.orderNumber} · ${dialog.row.customerName}` : undefined}>
        {dialog?.kind === 'failed' ? (
          <ReasonForm
            quick={swapping ? SWAP_FAILED_REASONS : FAILED_REASONS}
            confirmLabel="Mark not delivered"
            explain={swapping ? SWAP_FAILED_TEXT : `Bring the goods back to the shop. The shop will send the order out again${dialog.row.replacement ? '.' : ' or cancel it.'}`}
            onClose={close}
            onSubmit={async (reason, requestId) => {
              await markDeliveryFailed(dialog.row.id, { reason, requestId, attemptKey: dialog.row.attemptKey });
              return 'Recorded as not delivered.';
            }}
            onDone={onChanged}
          />
        ) : null}
      </Modal>
      <Modal open={dialog?.kind === 'collected'} onClose={close} title="Only faulty item collected" description={dialog?.kind === 'collected' ? `${dialog.row.orderNumber} · ${dialog.row.customerName}` : undefined}>
        {dialog?.kind === 'collected' ? (
          <ReasonForm
            quick={COLLECTED_REASONS.map((reason) => reason.text)}
            confirmLabel="Yes, collected"
            explain="Use this only if you have the faulty item and did not hand over the new one. Bring both to the shop. If the customer kept the faulty item, choose “Couldn’t deliver”."
            onClose={close}
            onSubmit={async (reason, requestId) => {
              const openBoxReason = hasOpenBox(dialog.row) ? COLLECTED_REASONS.find((entry) => reason.startsWith(entry.text))?.openBox : undefined;
              await markCollected(dialog.row.id, { reason, requestId, attemptKey: dialog.row.attemptKey, ...(openBoxReason ? { openBoxReason } : {}) });
              return 'Recorded. Bring both items to the shop.';
            }}
            onDone={onChanged}
          />
        ) : null}
      </Modal>
      <Modal open={dialog?.kind === 'picked'} onClose={close} title="Picked up?" description={dialog?.kind === 'picked' ? `Return ${dialog.row.reference} · ${dialog.row.order.customerName}` : undefined}>
        {dialog?.kind === 'picked' ? <PickedUpForm row={dialog.row} onClose={close} onDone={onChanged} /> : null}
      </Modal>
      <Modal open={dialog?.kind === 'missed'} onClose={close} title="Couldn't pick up" description={dialog?.kind === 'missed' ? `Return ${dialog.row.reference} · ${dialog.row.order.customerName}` : undefined}>
        {dialog?.kind === 'missed' ? (
          <ReasonForm
            quick={MISSED_REASONS}
            confirmLabel="Mark pickup missed"
            explain="The shop will arrange another day."
            onClose={close}
            onSubmit={async (reason, requestId) => {
              await markPickupMissed(dialog.row.id, { requestId, reason, attemptKey: dialog.row.attemptKey });
              return 'Recorded as missed.';
            }}
            onDone={onChanged}
          />
        ) : null}
      </Modal>
    </div>
  );
}

/** The buttons under a delivery, by where it stands. */
function DeliveryActions({ row, onOpen, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (row.orderStatus === 'PACKED') {
    const start = async () => {
      setBusy(true);
      try {
        await startDelivery(row.id, { requestId: randomId(), attemptKey: row.attemptKey });
        toast.success(`${row.orderNumber} is on its way.`);
        onChanged();
      } catch (error) {
        toast.error(isTaskChanged(error) ? TASK_CHANGED_MESSAGE : getErrorMessage(error));
        if (error instanceof ApiError && (error.status === 404 || error.status === 409)) onChanged();
      } finally {
        setBusy(false);
      }
    };
    return (
      <Button variant="primary" loading={busy} className="mt-3 min-h-11 w-full gap-1.5" onClick={start}>
        <Icon name="delivery" className="h-4 w-4" /> Start delivery
      </Button>
    );
  }
  if (row.orderStatus === 'OUT_FOR_DELIVERY') {
    return (
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="primary" className="min-h-11 gap-1.5" onClick={() => onOpen({ kind: 'delivered', row })}>
          <Icon name="check" className="h-4 w-4" /> {isSwap(row) ? 'Swap completed' : 'Delivered'}
        </Button>
        <Button className="min-h-11 gap-1.5 !text-danger" onClick={() => onOpen({ kind: 'failed', row })}>
          <Icon name="alert" className="h-4 w-4" /> Couldn&apos;t deliver
        </Button>
        {isSwap(row) ? (
          <Button className="col-span-2 min-h-11 gap-1.5" onClick={() => onOpen({ kind: 'collected', row })}>
            <Icon name="returns" className="h-4 w-4" /> Only faulty item collected
          </Button>
        ) : null}
        {hasOpenBox(row) ? (
          <Button className="col-span-2 min-h-11 gap-1.5 !text-danger" onClick={() => onOpen({ kind: 'refused', row })}>
            <Icon name="products" className="h-4 w-4" /> Customer refused the open-box items
          </Button>
        ) : null}
      </div>
    );
  }
  return <p className="mt-3 text-xs text-muted">The shop is still getting this order ready.</p>;
}

function Failure({ error }) {
  return error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null;
}

const hasOpenBox = (row) => row.items.some((item) => item.openBox);
/** Both items change hands in this visit. */
const isSwap = (row) => (row.replacement?.collect.length ?? 0) > 0;
const SWAP_FAILED_TEXT = 'Leave the faulty item with the customer, and bring the new one back to the shop.';

function CollectList({ items, className }) {
  return (
    <ul className={cn('space-y-0.5 text-sm text-fg', className)}>
      {items.map((item) => (
        <li key={`${item.productName}-${item.packLabel ?? ''}`}>
          {item.productName}{item.packLabel ? <span className="text-muted"> · {item.packLabel}</span> : null} <span className="text-muted">× {item.quantity}</span>
        </li>
      ))}
    </ul>
  );
}

function codeStepText({ state, canSend, rule }) {
  if (state === 'VERIFIED') return 'The delivery is verified.';
  if (!canSend) return rule === 'REQUIRED' ? 'No code can be sent for this order. Call the shop from the door.' : 'No code can be sent for this order.';
  return rule === 'REQUIRED' ? 'Ask for the customer’s delivery code.' : 'Ask for the customer’s delivery code if you can.';
}

/** What the customer's door asks for besides the cash, so the rider knows before ringing the bell. */
function DoorSteps({ row }) {
  if (row.orderStatus !== 'OUT_FOR_DELIVERY') return null;
  const steps = [
    row.verification && codeStepText(row.verification),
    hasOpenBox(row) && (row.replacement ? 'Let the customer look at the new item first.' : 'Let the customer look at the open-box items before they pay.'),
    isSwap(row) && 'Collect the faulty item before you hand over the new one.',
  ].filter(Boolean);
  if (steps.length === 0) return null;
  return (
    <ul className="mt-3 space-y-1 rounded-xl bg-bg px-3 py-2 text-sm text-fg">
      {steps.map((step) => <li key={step} className="flex items-start gap-2"><Icon name="info" className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {step}</li>)}
    </ul>
  );
}

/** The list is out of date (moved, sent out again...): says so, closes the form and reads the list again. */
function closeIfTaskChanged(failure, { toast, onClose, onDone }) {
  const gone = failure instanceof ApiError && failure.status === 404;
  if (!isTaskChanged(failure) && !gone) return false;
  toast.error(gone ? getErrorMessage(failure) : TASK_CHANGED_MESSAGE);
  onClose();
  onDone();
  return true;
}

/**
 * Delivered: first the customer's code (when the order needs one), then the open-box check, then the cash. The cash
 * is prefilled with what is due; less is allowed (the rest stays due). In a swap the faulty item takes the cash's place.
 */
function DeliveredForm({ row, onClose, onCancel, onDone, onRefused }) {
  const toast = useToast();
  const [verification, setVerification] = useState(row.verification);
  const [withoutCode, setWithoutCode] = useState(false);
  const openBox = hasOpenBox(row);
  const [accepted, setAccepted] = useState(false);
  const swapping = isSwap(row);
  const [collected, setCollected] = useState(false);
  const due = row.amountDuePaise;
  const [amount, setAmount] = useState(() => (due > 0 ? paiseToRupeeInput(due) : '0'));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // One retry key while this form is open: a double tap or a retry on a weak signal records it once.
  const [requestId] = useState(randomId);

  if (verification && verification.state !== 'VERIFIED' && !withoutCode) {
    const read = (answer) => answer.verification;
    return (
      <div className="space-y-4">
        <CodeCheck
          verification={verification}
          send={() => sendDeliveryCode(row.id, { attemptKey: row.attemptKey }).then(read)}
          verify={(code) => verifyDeliveryCode(row.id, { code, attemptKey: row.attemptKey }).then(read)}
          refresh={() => fetchDeliveryCode(row.id).then(read)}
          onChange={setVerification}
          onRefused={(failure) => closeIfTaskChanged(failure, { toast, onClose, onDone })}
          shopHelp="Call the shop: they can confirm the delivery with the customer by phone."
        />
        <ModalActions>
          <Button type="button" onClick={onCancel}>Not yet</Button>
          {verification.rule === 'OPTIONAL' ? <Button type="button" onClick={() => setWithoutCode(true)}>Continue without a code</Button> : null}
        </ModalActions>
      </div>
    );
  }

  const submit = async (event) => {
    event.preventDefault();
    if (openBox && !accepted) {
      setError('Let the customer look at the open-box items, then tick the box if they accept them.');
      return;
    }
    if (swapping && !collected) {
      setError('Collect every faulty item first, then tick the box.');
      return;
    }
    const paise = amount.trim() === '' ? 0 : parseRupeesToPaise(amount);
    if (paise === null) {
      setError('Enter the cash you collected, like 450 or 449.50. Enter 0 if you took none.');
      return;
    }
    if (paise > due) {
      setError(`Only ${formatCurrency(due)} is due. Do not take more than that.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = { requestId, attemptKey: row.attemptKey, ...(openBox ? { openBoxAccepted: true } : {}) };
      const result = swapping ? await markSwapped(row.id, body) : await markDelivered(row.id, { ...body, cashCollectedPaise: paise });
      toast.success(swapping ? 'Swap completed. Bring the faulty item to the shop.' : paise > 0 ? `Delivered. ${formatCurrency(paise)} cash recorded; you now hold ${formatCurrency(result.cashInHandPaise)}.` : 'Delivered.');
      onClose();
      onDone();
    } catch (failure) {
      if (isTaskChanged(failure)) {
        toast.error(TASK_CHANGED_MESSAGE);
        onClose();
        onDone();
        return;
      }
      setError(getErrorMessage(failure));
      setBusy(false);
      // The check no longer counts (money was given back since, or it is too old): start again with the code.
      if (failure instanceof ApiError && failure.code === 'VERIFICATION_REQUIRED') {
        toast.error(getErrorMessage(failure));
        setWithoutCode(false);
        fetchDeliveryCode(row.id).then((answer) => setVerification(answer.verification), () => undefined);
      }
      if (failure instanceof ApiError && failure.status === 404) onDone();
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {verification?.state === 'VERIFIED' ? <VerifiedNote verification={verification} /> : null}
      {openBox ? (
        <div className="space-y-3 rounded-xl border border-line p-3">
          <p className="text-sm text-fg">
            {row.replacement ? 'Let the customer look at the new item first.' : <>Let the customer look at the open-box items <strong>before</strong> you take any cash.</>}
          </p>
          <CheckboxField label="The customer looked at them and accepts them" checked={accepted} disabled={busy} onChange={(event) => setAccepted(event.target.checked)} />
          <button type="button" disabled={busy} onClick={onRefused} className="text-sm font-semibold text-danger hover:underline">The customer refuses them</button>
        </div>
      ) : null}
      {swapping ? (
        <div className="space-y-3 rounded-xl border border-line p-3">
          <p className="text-sm text-fg">Collect the faulty item, with all its parts:</p>
          <CollectList items={row.replacement.collect} />
          <CheckboxField label="I have all of these" checked={collected} disabled={busy} onChange={(event) => setCollected(event.target.checked)} />
        </div>
      ) : null}
      {due > 0 ? (
        <>
          <p className="text-sm text-fg">The customer should pay <strong>{formatCurrency(due)}</strong> in cash.</p>
          <TextField label="Cash you collected (₹)" required inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value)} hint="Count it before you leave. If they paid less, enter what you got; the rest stays due." />
        </>
      ) : (
        <p className="rounded-xl bg-success-soft px-3 py-2 text-sm font-semibold text-success">{row.replacement ? 'Replacement: no cash to collect.' : 'Already paid in full. Collect nothing.'}</p>
      )}
      <Failure error={error} />
      <ModalActions>
        <Button type="button" onClick={onCancel} disabled={busy}>Not yet</Button>
        <Button type="submit" variant="primary" loading={busy}>{swapping ? 'Yes, swap completed' : 'Yes, delivered'}</Button>
      </ModalActions>
    </form>
  );
}

/** The customer refused open-box items: why, in the shop's own list, and a note. Nothing is delivered and no cash is taken. */
function RefusedForm({ row, onClose, onDone }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(randomId);

  const submit = async (event) => {
    event.preventDefault();
    const chosen = OPEN_BOX_REASONS.find((entry) => entry.value === reason);
    if (!chosen) {
      setError('Choose why the customer refused them.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const detail = note.trim();
      await markDeliveryFailed(row.id, {
        reason: `Customer refused at the door: ${chosen.label.toLowerCase()}${detail ? `. ${detail}` : ''}`,
        openBoxReason: reason, requestId, attemptKey: row.attemptKey,
      });
      toast.success('Recorded. Bring all the goods back to the shop.');
      onClose();
      onDone();
    } catch (failure) {
      if (closeIfTaskChanged(failure, { toast, onClose, onDone })) return;
      setError(getErrorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="rounded-xl bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">
        {isSwap(row) ? SWAP_FAILED_TEXT : row.replacement ? 'Bring all the goods of this order back to the shop.' : 'Take no cash. If you already did, give it back. Bring all the goods of this order back to the shop.'}
      </p>
      <div role="group" aria-label="Why did they refuse?" className="flex flex-wrap gap-2">
        {OPEN_BOX_REASONS.map((entry) => (
          <button key={entry.value} type="button" aria-pressed={reason === entry.value} onClick={() => setReason(entry.value)} className={cn('rounded-full border px-3 py-1.5 text-sm', reason === entry.value ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-fg hover:border-primary')}>
            {entry.label}
          </button>
        ))}
      </div>
      <TextArea label="Note (optional)" rows={2} maxLength={200} placeholder="e.g. Corner of the box is crushed" value={note} onChange={(event) => setNote(event.target.value)} />
      <Failure error={error} />
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Back</Button>
        <Button type="submit" variant="danger" loading={busy}>Mark not delivered</Button>
      </ModalActions>
    </form>
  );
}

/** Goods collected. A receipt number is needed when cash goes back at the door. */
function PickedUpForm({ row, onClose, onDone }) {
  const toast = useToast();
  const refund = row.refundAtDoorPaise;
  const [receipt, setReceipt] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(randomId);

  const submit = async (event) => {
    event.preventDefault();
    if (refund > 0 && receipt.trim().length < 3) {
      setError('Write the receipt number of the cash you handed back (at least 3 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await markPickedUp(row.id, {
        requestId,
        attemptKey: row.attemptKey,
        ...(refund > 0 ? { receiptNumber: receipt.trim() } : {}),
        ...(note.trim().length >= 3 ? { note: note.trim() } : {}),
      });
      toast.success(refund > 0 ? `Picked up. ${formatCurrency(refund)} handed back; you now hold ${formatCurrency(result.cashInHandPaise)}.` : 'Picked up. Bring the goods to the shop.');
      onClose();
      onDone();
    } catch (failure) {
      if (isTaskChanged(failure)) {
        toast.error(TASK_CHANGED_MESSAGE);
        onClose();
        onDone();
        return;
      }
      setError(getErrorMessage(failure));
      setBusy(false);
      if (failure instanceof ApiError && failure.status === 404) onDone();
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <ul className="space-y-0.5 text-sm text-fg">
        {row.items.map((item) => (
          <li key={`${item.productName}-${item.packLabel ?? ''}`}>{item.productName}{item.packLabel ? ` · ${item.packLabel}` : ''} × {item.quantity}</li>
        ))}
      </ul>
      {refund > 0 ? (
        <>
          <p className="rounded-xl bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">Check the goods, then hand back {formatCurrency(refund)} in cash.</p>
          <TextField label="Receipt number" required maxLength={100} autoComplete="off" placeholder="From the refund slip" value={receipt} onChange={(event) => setReceipt(event.target.value)} />
        </>
      ) : null}
      <TextArea label="Note (optional)" rows={2} maxLength={300} placeholder="e.g. Box opened, all parts there" value={note} onChange={(event) => setNote(event.target.value)} />
      <Failure error={error} />
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Not yet</Button>
        <Button type="submit" variant="primary" loading={busy}>Yes, picked up</Button>
      </ModalActions>
    </form>
  );
}

/** A required reason, with the usual ones a tap away. */
function ReasonForm({ quick, confirmLabel, explain, onClose, onSubmit, onDone }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(randomId);

  const submit = async (event) => {
    event.preventDefault();
    if (reason.trim().length < 5) {
      setError('Say what happened (at least 5 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      toast.success(await onSubmit(reason.trim(), requestId));
      onClose();
      onDone();
    } catch (failure) {
      if (isTaskChanged(failure)) {
        toast.error(TASK_CHANGED_MESSAGE);
        onClose();
        onDone();
        return;
      }
      setError(getErrorMessage(failure));
      setBusy(false);
      if (failure instanceof ApiError && failure.status === 404) onDone();
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-muted">{explain}</p>
      <div className="flex flex-wrap gap-2">
        {quick.map((text) => (
          <button key={text} type="button" aria-pressed={reason === text} onClick={() => setReason(text)} className={cn('rounded-full border px-3 py-1.5 text-sm', reason === text ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-fg hover:border-primary')}>
            {text}
          </button>
        ))}
      </div>
      <TextArea label="What happened? (required)" required rows={2} minLength={5} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} />
      <Failure error={error} />
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Back</Button>
        <Button type="submit" variant="danger" loading={busy}>{confirmLabel}</Button>
      </ModalActions>
    </form>
  );
}

/** The rider's latest cash entries: collected, handed back, handed in, corrected. */
function MyCash() {
  const query = useApiQuery('rider-ledger:me', (signal) => fetchMyLedger({ limit: 10 }, signal));
  if (query.status !== 'success' || query.data.items.length === 0) return null;
  return (
    <section aria-labelledby="my-cash-title" className="mt-6 space-y-2">
      <h2 id="my-cash-title" className="text-sm font-semibold text-fg">My latest cash entries</h2>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-3 shadow-sm">
        {query.data.items.map((entry) => (
          <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="font-medium text-fg">{CASH_ENTRY_LABEL[entry.type] ?? entry.type}{entry.order ? <span className="font-mono text-muted"> · {entry.order.orderNumber}</span> : entry.returnReference ? <span className="font-mono text-muted"> · {entry.returnReference}</span> : null}</p>
              <p className="text-[11px] text-muted">{formatDateTime(entry.happenedAt)}{entry.type === 'HANDOVER' || entry.type === 'CORRECTION' ? ` · by ${entry.recordedByName}` : ''}</p>
            </div>
            <span className={cn('shrink-0 font-semibold tabular-nums', entry.amountPaise > 0 ? 'text-success' : 'text-warning')}>
              {entry.amountPaise > 0 ? '+' : '−'}{formatCurrency(Math.abs(entry.amountPaise))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Figure({ label, value, tone = 'text-fg' }) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2 ring-1 ring-line">
      <dt className="text-[11px] font-medium text-muted">{label}</dt>
      <dd className={cn('text-lg font-bold tabular-nums', tone)}>{value}</dd>
    </div>
  );
}

/** Who and where, with the customer's delivery note and big buttons to call and to open the map (at their pin, if any). */
function Place({ place, name, phone }) {
  const maps = mapsLink(place);
  return (
    <div className="mt-2">
      <p className="text-sm font-medium text-fg">{name}</p>
      <p className="text-xs text-muted">{addressLine(place)}</p>
      {place.deliveryInstructions ? (
        <p className="mt-2 whitespace-pre-line break-words rounded-lg bg-warning-soft px-3 py-2 text-sm text-fg">
          <span className="font-semibold">Delivery note:</span> {place.deliveryInstructions}
        </p>
      ) : null}
      {place.pinPincodeMismatch ? (
        <p className="mt-2 flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" /> The pin may be wrong. Call the customer before you go.
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <a href={`tel:${phone}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium text-fg hover:bg-bg">
          <Icon name="call" className="h-4 w-4 text-primary" /> Call {phone}
        </a>
        <a href={maps.href} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium text-fg hover:bg-bg">
          <Icon name="location" className="h-4 w-4 text-primary" /> {maps.label}
        </a>
      </div>
    </div>
  );
}
