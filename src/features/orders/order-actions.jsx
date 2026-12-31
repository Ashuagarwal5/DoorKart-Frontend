'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CheckboxField } from '@/components/ui/field';
import { Dropdown } from '@/components/ui/dropdown';
import { useToast } from '@/components/ui/toast';
import { Icon } from '@/components/ui/icons';
import { Tooltip } from '@/components/ui/tooltip';
import { useAdmin } from '@/features/auth/auth-context';
import { OPEN_BOX_REASONS } from '@/constants/delivery';
import { orderAction, ORDER_ACTION_DONE } from '@/constants/status';
import { isSwapPending } from '@/features/returns/replacement-badge';
import { changeOrderStatus, recordCashCollected, reopenDelivery, undoCashCollection } from '@/services/api/admin-api';
import { formatCurrency } from '@/utils/money';
import { ApiError } from '@/services/api/api-error';
import { cn } from '@/utils/cn';

/**
 * What the admin is asked to confirm for each status change that matters. The text only
 * describes what the backend does; whether the change is allowed is decided by the server.
 */
const CONFIRMATIONS = {
  CONFIRMED: {
    title: 'Confirm this order?',
    tone: 'primary',
    noteLabel: 'Note (optional)',
    body: <p>The order is confirmed and moves on to packing.</p>,
  },
  PACKED: {
    title: 'Mark this order as packed?',
    tone: 'primary',
    noteLabel: 'Note (optional)',
    body: <p>Check that every item is in the parcel.</p>,
  },
  OUT_FOR_DELIVERY: {
    title: 'Send this order out for delivery?',
    tone: 'primary',
    noteLabel: 'Note (optional)',
    body: <p>The order is shown as on its way. It can no longer be cancelled unless the delivery fails.</p>,
  },
  DELIVERED: {
    title: 'Mark this order as delivered?',
    tone: 'primary',
    noteLabel: 'Note (optional)',
    body: (
      <>
        <p>
          This <strong>finalizes the inventory sale</strong>: the ordered quantities are taken out of stock.
        </p>
        <p>
          If you press this by mistake, only a super admin can correct it, and only before the cash is recorded as
          collected. Delivering does not record the cash as collected; that is a separate step.
        </p>
      </>
    ),
  },
  CANCELLED: {
    title: 'Cancel this order?',
    tone: 'danger',
    noteLabel: 'Reason (optional)',
    body: (
      <>
        <p>The order stays on record with its totals, and the stock reserved for it goes back on sale.</p>
        <p>
          <strong>It cannot be undone.</strong>
        </p>
      </>
    ),
  },
  DELIVERY_FAILED: {
    title: 'Mark the delivery as failed?',
    tone: 'primary',
    noteLabel: 'What happened? (required)',
    minNoteLength: 5,
    body: (
      <p>
        The stock stays reserved for this order. You can send it out again, or cancel it later.
      </p>
    ),
  },
};

/** Delivered, with the faulty item collected in the same visit. Not a status of its own: the server gets both facts together. */
const SWAP = 'SWAP';
const SWAP_CONFIRMATION = {
  title: 'Swap completed?',
  tone: 'primary',
  noteLabel: 'Note (optional)',
  body: (
    <>
      <p>Press this only when <strong>both</strong> happened: you have the faulty item, and the customer has the good one. There is nothing to pay.</p>
      <p>The good item leaves your stock. Check the faulty one at the shop afterwards. A mistake can be undone only by a super admin, until the faulty item is checked.</p>
    </>
  ),
};

/** Turning down a new order is the same cancellation, worded as the decision the shop is making. */
const REJECTION = {
  title: 'Reject this order?',
  tone: 'danger',
  noteLabel: 'Reason for rejecting (optional)',
  body: (
    <>
      <p>The order is cancelled and the stock reserved for it goes back on sale.</p>
      <p>
        <strong>It cannot be undone.</strong>
      </p>
    </>
  ),
};

const APPROVAL = { ...CONFIRMATIONS.CONFIRMED, title: 'Approve this order?' };

/** Every change is confirmed first, so a stray click moves nothing. */
function confirmationFor(from, to) {
  if (to === SWAP) return SWAP_CONFIRMATION;
  if (from === 'PLACED' && to === 'CANCELLED') return REJECTION;
  if (from === 'PLACED' && to === 'CONFIRMED') return APPROVAL;
  return CONFIRMATIONS[to];
}

const actionOf = (from, to) => (to === SWAP ? { label: 'Swap completed' } : orderAction(from, to));

const ACTION_ICON = {
  [SWAP]: 'refresh',
  CONFIRMED: 'check',
  PACKED: 'products',
  OUT_FOR_DELIVERY: 'delivery',
  DELIVERED: 'check',
  CANCELLED: 'close',
  DELIVERY_FAILED: 'alert',
};

/**
 * The buttons for moving an order along. They come straight from the server's
 * `allowedNextStatuses`: if the server does not list a status, there is no button for it.
 */
export function OrderActions({ order, onChanged, compact = false, quiet = false }) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(null);
  // What was found at the door, for orders with open-box items.
  const [openBoxAccepted, setOpenBoxAccepted] = useState(false);
  const [openBoxReason, setOpenBoxReason] = useState('');
  // A swap that failed halfway: the faulty item came along, the good one was not handed over.
  const [oldItemCollected, setOldItemCollected] = useState(false);
  const open = (status) => {
    setOldItemCollected(false);
    setOpenBoxAccepted(false);
    setOpenBoxReason('');
    setConfirming(status);
  };

  /** Runs the change. A refusal (409) means the order moved on elsewhere, so refresh first. */
  const apply = async (choice, note) => {
    const status = choice === SWAP ? 'DELIVERED' : choice;
    const door = choice === SWAP || (choice === 'DELIVERY_FAILED' && oldItemCollected) ? { oldItemCollected: true } : {};
    if (order.openBox && status === 'DELIVERED') {
      if (!openBoxAccepted) throw new ApiError('OPEN_BOX_CHECK_REQUIRED', 'Tick the box once the customer has looked at the open-box items and accepts them.');
      door.openBoxAccepted = true;
    }
    if (order.openBox && status === 'DELIVERY_FAILED' && openBoxReason) door.openBoxReason = openBoxReason;
    try {
      await changeOrderStatus(order.id, status, note, door);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        onChanged();
      }
      throw error;
    }
    toast.success(choice === SWAP ? 'Swap completed. Now check the faulty item on the original order.' : ORDER_ACTION_DONE[status]);
    onChanged();
  };

  const allowed = order.allowedNextStatuses ?? [];
  // The server leaves plain "Delivered" out while the faulty item is still to be collected: the swap takes its place.
  const canSwap = order.orderStatus === 'OUT_FOR_DELIVERY' && isSwapPending(order);
  const nextStatuses = canSwap ? [SWAP, ...allowed] : allowed;

  if (nextStatuses.length === 0) {
    if (compact) return null;
    // "quiet": the page already says what state the order is in, so only the way back is offered.
    return quiet ? (
      <ReopenDeliveryAction order={order} onChanged={onChanged} />
    ) : (
      <div className="space-y-3">
        <p className="text-sm text-muted">
          This order is {order.orderStatus === 'DELIVERED' ? 'delivered' : 'cancelled'}, so its status can no longer change.
        </p>
        <ReopenDeliveryAction order={order} onChanged={onChanged} />
      </div>
    );
  }

  const from = order.orderStatus;
  const confirmation = confirming ? confirmationFor(from, confirming) : undefined;

  return (
    <>
      <div className={compact ? 'flex flex-wrap justify-end gap-1.5 md:flex-nowrap' : 'flex flex-wrap gap-2'}>
        {nextStatuses.map((status) => {
          const action = actionOf(from, status);
          const isNegative = status === 'CANCELLED' || status === 'DELIVERY_FAILED';
          const button = (
            <Button
              key={status}
              size={compact ? 'iconSm' : undefined}
              variant={isNegative ? 'secondary' : 'primary'}
              className={cn('gap-1.5 whitespace-nowrap', isNegative && '!text-danger')}
              aria-label={compact ? `${action.label} ${order.orderNumber}` : undefined}
              onClick={() => open(status)}>
              <Icon name={ACTION_ICON[status]} className="h-4 w-4" />
              {compact ? null : action.label}
            </Button>
          );
          return compact ? <Tooltip key={status} label={action.label}>{button}</Tooltip> : button;
        })}
      </div>

      <ConfirmDialog
        open={confirming !== null && confirmation !== undefined}
        title={confirmation?.title ?? ''}
        tone={confirmation?.tone}
        noteLabel={confirmation?.noteLabel}
        minNoteLength={confirmation?.minNoteLength}
        confirmLabel={confirming ? actionOf(from, confirming).label : ''}
        onClose={() => setConfirming(null)}
        onConfirm={(note) => (confirming ? apply(confirming, note) : Promise.resolve())}>
        {confirming === 'DELIVERED' && order.kind === 'REPLACEMENT' ? (
          <p>This completes the replacement and takes the items out of stock. There is nothing to collect. Press it only when the customer has the goods: a mistake can be undone only by a super admin, on the original order.</p>
        ) : confirming === 'DELIVERY_FAILED' && order.kind === 'REPLACEMENT' ? (
          <p>The stock stays kept aside for this replacement. You can send it out again, or decide something else on the original order.</p>
        ) : confirmation?.body}
        {confirming === 'DELIVERED' || confirming === SWAP ? <CodeNotice verification={order.handover?.verification} /> : null}
        {canSwap && confirming === 'DELIVERY_FAILED' ? (
          <CheckboxField label="The faulty item was collected, only the good one was not handed over" checked={oldItemCollected} onChange={(event) => setOldItemCollected(event.target.checked)} />
        ) : null}
        {order.openBox && (confirming === 'DELIVERED' || confirming === SWAP) ? (
          <CheckboxField label="The customer looked at the open-box items and accepts them" checked={openBoxAccepted} onChange={(event) => setOpenBoxAccepted(event.target.checked)} />
        ) : null}
        {order.openBox && confirming === 'DELIVERY_FAILED' ? (
          <Dropdown
            label="Did the customer refuse open-box items?"
            value={openBoxReason}
            onChange={setOpenBoxReason}
            options={[{ value: '', label: 'No, something else happened' }, ...OPEN_BOX_REASONS.map((reason) => ({ value: reason.value, label: `Yes: ${reason.label.toLowerCase()}` }))]}
          />
        ) : null}
        {openBoxReason ? <p>The goods must be checked when they are back, before the order can go out again or be cancelled.</p> : null}
      </ConfirmDialog>
    </>
  );
}

/** Said before "Delivered" when the customer's code was not checked yet. The server refuses it when a code is required. */
function CodeNotice({ verification }) {
  if (!verification || verification.state === 'VERIFIED') return null;
  return (
    <p className="rounded-lg bg-warning-soft px-3 py-2 text-warning">
      {verification.rule === 'REQUIRED'
        ? 'This order needs the customer’s delivery code first, or a confirmation by phone. See "Check at the door" on this page.'
        : 'The customer’s delivery code was not checked. The order will show "Delivered without a code".'}
    </p>
  );
}

const BY_SHOP = 'shop';

/**
 * "Mark cash collected" for a cash-on-delivery order: the rest of the total, in cash. It is its own action and
 * is never implied by delivery. It shows only when the server says collection is possible. When the order has a
 * rider, the admin says who took the cash: a rider's cash counts as theirs until they hand it to the shop.
 */
export function CollectCashAction({ order, onChanged, compact = false }) {
  const toast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [collector, setCollector] = useState(BY_SHOP);

  if (!order.canCollectPayment) {
    return null;
  }

  const due = order.amountDuePaise ?? order.grandTotalPaise;
  const open = () => {
    // A rider switched off since can no longer carry cash, so the shop is the starting choice then.
    setCollector(order.rider && order.rider.isActive !== false ? order.rider.id : BY_SHOP);
    setIsOpen(true);
  };

  return (
    <>
      {compact ? (
        <Tooltip label="Mark cash collected">
          <Button variant="primary" size="iconSm" aria-label={`Mark cash collected for ${order.orderNumber}`} onClick={open}>
            <Icon name="rupee" className="h-4 w-4" />
          </Button>
        </Tooltip>
      ) : (
        <Button variant="primary" onClick={open}>
          Mark cash collected
        </Button>
      )}
      <ConfirmDialog
        open={isOpen}
        title="Record cash collection?"
        confirmLabel="Yes, cash received"
        noteLabel="Note (optional)"
        onClose={() => setIsOpen(false)}
        onConfirm={async (note) => {
          try {
            await recordCashCollected(order.id, note, collector === BY_SHOP ? undefined : collector);
          } catch (error) {
            if (error instanceof ApiError && error.status === 409) {
              onChanged();
            }
            throw error;
          }
          toast.success('Cash collection recorded.');
          onChanged();
        }}>
        <p>
          Confirm that <strong>{formatCurrency(due)}</strong> in cash has been received for {order.orderNumber}
          {due < order.grandTotalPaise ? <> (the rest of {formatCurrency(order.grandTotalPaise)})</> : null}.
        </p>
        {order.rider && order.rider.isActive !== false ? (
          <Dropdown
            label="Who took the cash?"
            value={collector}
            onChange={setCollector}
            options={[{ value: order.rider.id, label: `${order.rider.name} (rider)` }, { value: BY_SHOP, label: 'The shop (at the counter)' }]}
          />
        ) : null}
      </ConfirmDialog>
    </>
  );
}

/**
 * Correction for cash marked collected by mistake. Super admins only; the server also refuses it
 * once a return case exists. A reason is required and is kept in the payment history.
 */
export function UndoCashAction({ order, onChanged }) {
  const admin = useAdmin();
  const toast = useToast();
  const [isOpen, setIsOpen] = useState(false);

  if (admin.role !== 'SUPER_ADMIN' || order.paymentStatus !== 'COLLECTED') {
    return null;
  }

  return (
    <>
      <Button onClick={() => setIsOpen(true)}>Marked collected by mistake?</Button>
      <ConfirmDialog
        open={isOpen}
        title="Undo cash collection?"
        tone="danger"
        confirmLabel="Undo collection"
        noteLabel="Reason (required)"
        minNoteLength={5}
        onClose={() => setIsOpen(false)}
        onConfirm={async (reason) => {
          try {
            await undoCashCollection(order.id, reason);
          } catch (error) {
            if (error instanceof ApiError && error.status === 409) {
              onChanged();
            }
            throw error;
          }
          toast.success('Cash collection undone. The payment is pending again.');
          onChanged();
        }}>
        <p>
          The payment for {order.orderNumber} goes back to <strong>Pending</strong>. The customer may already have been
          sent a payment notification.
        </p>
      </ConfirmDialog>
    </>
  );
}

/**
 * Correction for an order marked delivered by mistake. Super admins only, and only while the
 * cash is not recorded as collected; the server also refuses it once a return case exists.
 * A reason is required: it is the only record of why a delivered order was changed.
 */
function ReopenDeliveryAction({ order, onChanged }) {
  const admin = useAdmin();
  const toast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  // Did the goods come back to the shop? Asked every time: it decides whether return windows start again.
  const [goodsReturned, setGoodsReturned] = useState(null);

  // The delivery of a replacement is undone on its case, on the original order, together with the case itself.
  if (admin.role !== 'SUPER_ADMIN' || order.orderStatus !== 'DELIVERED' || order.kind === 'REPLACEMENT') {
    return null;
  }
  if (order.paymentStatus !== 'PENDING') {
    return (
      <p className="max-w-60 text-right text-xs text-muted">
        Cash is recorded as collected, so this delivery can no longer be reopened.
      </p>
    );
  }

  return (
    <>
      <Button variant="ghost" onClick={() => { setGoodsReturned(null); setIsOpen(true); }} className="gap-2 text-muted hover:text-danger">
        <Icon name="returns" className="h-4 w-4" /> Delivered by mistake? Reopen
      </Button>
      <ConfirmDialog
        open={isOpen}
        title="Reopen this delivery?"
        tone="danger"
        confirmLabel="Reopen delivery"
        noteLabel="Reason (required)"
        minNoteLength={5}
        onClose={() => setIsOpen(false)}
        onConfirm={async (reason) => {
          if (goodsReturned === null) throw new ApiError('GOODS_RETURNED_REQUIRED', 'Choose whether the goods came back to the shop.');
          try {
            await reopenDelivery(order.id, reason, goodsReturned);
          } catch (error) {
            if (error instanceof ApiError && error.status === 409) {
              onChanged();
            }
            throw error;
          }
          toast.success('Delivery reopened. The order is out for delivery again.');
          onChanged();
        }}>
        <p>
          {order.orderNumber} goes back to <strong>Out for delivery</strong>. The stock taken out when it was marked
          delivered is put back and reserved for this order again, and your reason is saved in the order history.
        </p>
        <p>The customer is not notified. You can then mark it delivered properly, or as failed.</p>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-fg">Did the goods come back to the shop?</legend>
          {[
            { value: true, label: 'Yes, the goods are back with us', help: 'The next delivery is a real redelivery: return windows start again from it.' },
            { value: false, label: 'No, only the status was wrong', help: 'The customer has the goods: return windows keep counting from the first delivery.' },
          ].map((choice) => (
            <label key={String(choice.value)} className="flex cursor-pointer items-start gap-2 rounded-lg border border-line p-2.5 text-sm hover:border-primary">
              <input type="radio" name="goods-returned" className="mt-0.5" checked={goodsReturned === choice.value} onChange={() => setGoodsReturned(choice.value)} />
              <span>
                <span className="font-medium text-fg">{choice.label}</span>
                <span className="block text-xs text-muted">{choice.help}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </ConfirmDialog>
    </>
  );
}
