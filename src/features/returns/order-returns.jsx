'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { CheckboxField, TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { QueryView, TextSkeleton } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { useAdmin } from '@/features/auth/auth-context';
import { useApiQuery } from '@/hooks/use-api-query';
import { ApiError } from '@/services/api/api-error';
import { createReturn, fetchOrderReturns, fetchRefundQuote, returnAction } from '@/services/api/returns-api';
import { fetchRiders } from '@/services/api/riders-api';
import { Dropdown } from '@/components/ui/dropdown';
import { landmarkText } from '@/utils/address';
import { cn } from '@/utils/cn';
import { formatDate, formatDateTime } from '@/utils/date';
import { formatCurrency, paiseToRupeeInput, parseRupeesToPaise } from '@/utils/money';
import { randomId } from '@/utils/random-id';
import { parseLocalInput, toLocalInput } from '@/utils/sale';

import { awaitsSwap, FAULT_REASON_LABEL, replacementInOrder, replacementOptions, undoableStep } from './replacement-model';
import { ApproveReplacementFields, RefundInsteadFields, ReplacementFacts, UndoFields } from './replacement-steps';
import { customerReasonLabel, REQUESTED_BY_LABEL, RETURN_KIND_LABEL, RETURN_STATUS_TONE, refundOwed, shopDay, shopDayOf } from './return-labels';
import { useReturnMutation } from './use-return-mutation';

/** What each case type means, for the type picker. */
const KIND_INFO = {
  RETURN_REFUND: { icon: 'returns', text: 'Goods come back and cash is handed back.' },
  REFUND_ONLY: { icon: 'rupee', text: 'Cash back only; nothing is returned.' },
  RETURN_ONLY: { icon: 'products', text: 'Goods come back with no refund.' },
  REPLACEMENT: { icon: 'refresh', text: 'Something is wrong with it: they get a good one, free.' },
};
const STATUS_TEXT = { REQUESTED: 'Needs review', APPROVED: 'In progress', REJECTED: 'Rejected', COMPLETED: 'Completed', WITHDRAWN: 'Withdrawn by the customer' };
const EVENT_TEXT = {
  REQUEST: 'Request recorded',
  APPROVE: 'Approved',
  REJECT: 'Rejected',
  WITHDRAW: 'Withdrawn by the customer in the app',
  SCHEDULE_PICKUP: 'Pickup planned',
  PICKUP_FAILED: 'Pickup missed',
  PICK_UP: 'Picked up from the customer',
  RECEIVE: 'Goods received and inspected',
  RESTOCK: 'Sellable units restocked',
  PAY_REFUND: 'Cash refund handed back',
  RESERVE_STOCK: 'Stock kept aside for the replacement',
  WAIT_FOR_STOCK: 'Replacement waits for stock',
  OFFER_REFUND: 'Refund offered instead',
  CONVERT_TO_REFUND: 'Changed to a refund, agreed by the customer',
  CLOSE_WITHOUT_REPLACEMENT: 'Closed without a replacement',
  REPLACEMENT_DELIVERED: 'Replacement delivered',
  SWAP_COMPLETED: 'Swapped at the door: faulty item collected, good one handed over',
  OLD_ITEM_COLLECTED: 'Only the faulty item collected',
  SWAP_UNDONE: 'Undone: it was recorded by mistake',
  COMPLETE: 'Case closed',
};
const QUICK_REASONS = ['Damaged on arrival', 'Wrong item delivered', 'Not as described', 'Customer changed mind', 'Missing parts'];
/** Ready-made reasons the customer may be told when a case is rejected. */
const CUSTOMER_REJECT_REASONS = ['The item has been used.', 'Parts or packaging are missing.', 'The damage is not covered by our returns policy.', 'This item cannot be returned.'];
const NOT_REPLACED_REASONS = ['We tested it and it works.', 'The damage happened after delivery.', 'Parts or packaging are missing.'];
const MISSED_REASONS = ['Customer not at home', 'Phone not answered', 'Customer asked for another day', 'Could not find the address', 'Customer refused to hand it over'];
const NO_ONE = '';
const OTHER_PERSON = 'other';
const SLOTS = ['10 am–12 pm', '12–2 pm', '2–4 pm', '4–6 pm', '6–8 pm'];

/** The short reference customers see in notifications. */
const caseRef = (id) => `RT-${id.slice(-6).toUpperCase()}`;

export function OrderReturnsPanel({ orderId, orderUpdatedAt }) {
  const query = useApiQuery(`returns:${orderId}:${orderUpdatedAt}`, () => fetchOrderReturns(orderId));
  return (
    <Card
      title="Returns, refunds & replacements"
      className="print:hidden"
      action={
        <Tooltip label="Refresh cases">
          <button type="button" aria-label="Refresh cases" onClick={query.reload} className="flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface text-muted hover:bg-bg hover:text-fg">
            <Icon name="refresh" className={cn('h-4 w-4', query.isRefreshing && 'animate-spin')} />
          </button>
        </Tooltip>
      }>
      <QueryView query={query} skeleton={<TextSkeleton />}>
        {(data) => <ReturnsBody data={data} reload={query.reload} />}
      </QueryView>
    </Card>
  );
}

function ReturnsBody({ data, reload }) {
  const delivered = data.order.orderStatus === 'DELIVERED';
  if (!delivered && data.cases.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <Icon name="info" className="h-4 w-4" /> A return, refund or replacement can be recorded once the order is delivered.
      </p>
    );
  }
  const hasOpenCase = data.cases.some((row) => row.status === 'REQUESTED' || row.status === 'APPROVED');
  return (
    <div className="space-y-4">
      <MoneySummary summary={data.summary} />
      {data.cases.map((row) => <ReturnCaseCard key={row.id} row={row} reload={reload} />)}
      {delivered && !hasOpenCase ? (
        <CreateReturnForm data={data} onSaved={reload} />
      ) : delivered ? (
        <p className="flex items-center gap-2 rounded-lg bg-bg px-3 py-2 text-xs text-muted">
          <Icon name="info" className="h-3.5 w-3.5" /> Finish or reject the open case before recording another one.
        </p>
      ) : null}
    </div>
  );
}

function MoneySummary({ summary }) {
  const tiles = [
    { label: 'Cash collected', value: summary.collectedPaise, tone: 'text-fg' },
    { label: 'Refunded', value: summary.completedRefundPaise, tone: 'text-fg' },
    { label: 'Awaiting payout', value: summary.approvedAwaitingPaise, tone: summary.approvedAwaitingPaise > 0 ? 'text-warning' : 'text-fg' },
    { label: 'Available to approve', value: summary.remainingRefundablePaise, tone: 'text-primary' },
    { label: 'Net cash retained', value: summary.netCashRetainedPaise, tone: 'text-fg' },
  ];
  return (
    <div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl bg-bg px-3 py-2">
            <dt className="truncate text-[11px] font-medium text-muted">{tile.label}</dt>
            <dd className={cn('text-base font-bold tabular-nums', tile.tone)}>{formatCurrency(tile.value)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1.5 text-[11px] text-muted">Refunds are handed back in cash and recorded here; the order’s delivery and cash collection stay as they were.</p>
    </div>
  );
}

/**
 * The steps a case goes through for its type, each done or not, with its date. Steps can finish out of
 * order: a refund paid at the door is done before the goods are inspected at the shop.
 */
function caseSteps(row) {
  if (row.status === 'WITHDRAWN') {
    return [
      { label: 'Requested', at: row.createdAt, done: true },
      { label: 'Withdrawn', at: row.withdrawnAt, done: true, bad: true },
    ];
  }
  if (row.status === 'REJECTED') {
    return [
      { label: 'Requested', at: row.createdAt, done: true },
      { label: 'Rejected', at: row.rejectedAt, done: true, bad: true },
    ];
  }
  const steps = [
    { label: 'Requested', at: row.createdAt, done: true },
    { label: 'Approved', at: row.approvedAt, done: Boolean(row.approvedAt) },
  ];
  const noRefund = row.status === 'COMPLETED' && (row.approvedAmountPaise ?? 0) === 0;
  const refund =
    row.kind === 'RETURN_ONLY' || row.kind === 'REPLACEMENT'
      ? null
      : { label: noRefund ? 'No refund due' : 'Refunded', at: row.refundPaidAt ?? (noRefund ? row.completedAt : null), done: Boolean(row.refundPaidAt) || noRefund };
  if (row.kind === 'REFUND_ONLY') return [...steps, refund];
  const broughtIn = Boolean(row.receivedAt) && !row.pickedUpAt;
  const planned = row.goodsStage === 'PICKUP_SCHEDULED' ? `Planned ${formatDate(row.pickupScheduledFor)}` : null;
  const pickup = { label: broughtIn ? 'Brought to shop' : 'Picked up', at: row.pickedUpAt ?? (broughtIn ? row.receivedAt : null), done: Boolean(row.pickedUpAt || row.receivedAt), sub: planned };
  const inspected = { label: 'Inspected', at: row.receivedAt, done: Boolean(row.receivedAt) };
  if (row.kind === 'REPLACEMENT') {
    const replaced = { label: 'Replaced', at: row.replacement.replacedAt, done: Boolean(row.replacement.replacedAt) };
    return row.replacement.mode === 'SWAP' ? [...steps, pickup, replaced, inspected] : [...steps, pickup, inspected, replaced];
  }
  if (!refund) return [...steps, pickup, inspected];
  return row.refundTiming === 'AT_PICKUP' ? [...steps, pickup, refund, inspected] : [...steps, pickup, inspected, refund];
}

function CaseProgress({ row }) {
  const steps = caseSteps(row);
  const current = steps.findIndex((step) => !step.done);
  return (
    <ol className="flex items-start">
      {steps.map((step, index) => (
        <li key={step.label} className="relative flex flex-1 flex-col items-center text-center">
          {index > 0 ? (
            <span aria-hidden="true" className={cn('absolute right-1/2 top-3 h-0.5 w-full', step.done ? (step.bad ? 'bg-danger' : 'bg-primary') : 'bg-line')} />
          ) : null}
          <span
            className={cn(
              'relative z-10 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ring-4 ring-surface',
              step.done ? (step.bad ? 'bg-danger text-white' : 'bg-primary text-on-primary') : index === current ? 'border-2 border-primary bg-surface text-primary' : 'border border-line bg-surface text-muted'
            )}>
            {step.done ? <Icon name={step.bad ? 'close' : 'check'} className="h-3.5 w-3.5" /> : index + 1}
          </span>
          <span className={cn('mt-1 text-[11px] font-semibold', step.done ? 'text-fg' : index === current ? 'text-primary' : 'text-muted')}>{step.label}</span>
          <span className="text-[10px] text-muted">{step.at ? formatDateTime(step.at) : (step.sub ?? (index === current ? 'Next' : ''))}</span>
        </li>
      ))}
    </ol>
  );
}

/** Where the goods are and where the money went, in a few short lines. */
function CaseFacts({ row }) {
  const facts = [];
  const open = row.status === 'APPROVED';
  if (row.status === 'WITHDRAWN') {
    facts.push({ icon: 'info', tone: 'text-muted', text: `The customer withdrew this request in the app on ${formatDateTime(row.withdrawnAt)}. Nothing was collected or refunded.` });
  }
  if (row.status === 'REJECTED' && row.customerRejectionReason) {
    facts.push({ icon: 'info', tone: 'text-fg', text: `The customer was told: “${row.customerRejectionReason}”` });
  }
  if (open && row.goodsStage === 'PICKUP_SCHEDULED') {
    const overdue = shopDayOf(row.pickupScheduledFor) < shopDay(0);
    facts.push({
      icon: 'calendar',
      tone: overdue ? 'text-danger' : 'text-fg',
      text: `${overdue ? 'Pickup overdue, planned for' : 'Pickup planned for'} ${formatDate(row.pickupScheduledFor)}${row.pickupSlot ? `, ${row.pickupSlot}` : ''}${row.pickupAssigneeName ? ` · ${row.pickupAssigneeName} goes` : ''}`,
    });
  }
  if (open && row.goodsStage === 'WAITING' && row.kind !== 'REFUND_ONLY') {
    facts.push({ icon: 'location', tone: 'text-muted', text: awaitsSwap(row) ? 'The faulty item is still with the customer. It is collected when the replacement is delivered.' : 'The goods are still with the customer. Plan a pickup, or record them when the customer brings them in.' });
  }
  const missed = row.pickupAttempts - (row.pickedUpAt ? 1 : 0);
  if (missed > 0) facts.push({ icon: 'alert', tone: 'text-warning', text: `${missed} missed pickup${missed === 1 ? '' : 's'}` });
  if (row.pickedUpAt) facts.push({ icon: 'delivery', tone: 'text-fg', text: `Picked up ${formatDateTime(row.pickedUpAt)} by ${row.pickedUpByName}` });
  if (open && row.refundTiming === 'AT_PICKUP' && !row.refundPaidAt) facts.push({ icon: 'rupee', tone: 'text-fg', text: `The rider hands ${formatCurrency(row.approvedAmountPaise ?? 0)} back at the door during pickup.` });
  if (row.refundPaidAt) {
    const where = row.pickedUpAt && row.refundPaidAt === row.pickedUpAt ? 'at the door' : 'at the shop';
    facts.push({ icon: 'check', tone: 'text-success', text: `${formatCurrency(row.approvedAmountPaise ?? 0)} handed back ${where} by ${row.refundPaidByName}`, receipt: row.payoutReference });
  }
  if (facts.length === 0) return null;
  return (
    <ul className="space-y-1">
      {facts.map((fact) => (
        <li key={fact.text} className={cn('flex items-start gap-2 text-sm', fact.tone)}>
          <Icon name={fact.icon} className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {fact.text}
            {fact.receipt ? (
              <>
                {' · receipt '}
                <span className="font-mono font-semibold">{fact.receipt}</span>
              </>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ReturnCaseCard({ row, reload }) {
  const isSuperAdmin = useAdmin().role === 'SUPER_ADMIN';
  const open = row.status === 'REQUESTED' || row.status === 'APPROVED';
  // A finished replacement still has one step: taking back a delivery recorded by mistake.
  const hasSteps = open || (isSuperAdmin && undoableStep(row) !== null);
  const amountLabel = row.refundPaidAt ? 'Paid back' : row.status === 'COMPLETED' ? 'Refund' : 'Approved';
  return (
    // No overflow clipping here: date choosers in the step form open over the card's edges.
    <section className={cn('rounded-xl border', open ? 'border-primary/40 shadow-sm' : 'border-line')}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-t-xl border-b border-line bg-tint px-4 py-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface text-primary ring-1 ring-line">
          <Icon name={KIND_INFO[row.kind].icon} className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
            {RETURN_KIND_LABEL[row.kind]}
            <Badge tone={RETURN_STATUS_TONE[row.status]}>{STATUS_TEXT[row.status]}</Badge>
            {row.requestedBy === 'CUSTOMER' ? <Badge tone="primary">{REQUESTED_BY_LABEL.CUSTOMER}</Badge> : null}
            {row.status === 'APPROVED' && row.refundTiming === 'AT_PICKUP' && !row.refundPaidAt ? <Badge tone="info">Refund at the door</Badge> : null}
          </p>
          <p className="text-[11px] text-muted" title={`Case ${row.id}`}>{caseRef(row.id)} · opened {formatDateTime(row.createdAt)}</p>
        </div>
        <div className="flex basis-full gap-4 pl-11 sm:basis-auto sm:pl-0 sm:text-right">
          {row.requestedAmountPaise > 0 ? <Amount label="Requested" value={row.requestedAmountPaise} /> : null}
          {row.approvedAmountPaise !== null && row.kind !== 'REPLACEMENT' ? <Amount label={amountLabel} value={row.approvedAmountPaise} strong /> : null}
        </div>
      </header>

      <div className="space-y-4 p-4">
        <CaseProgress row={row} />

        <CaseReason row={row} />

        {row.replacement ? <ReplacementFacts row={row} /> : null}

        <CaseFacts row={row} />

        {row.items.length > 0 ? (
          <div className="overflow-hidden rounded-lg border border-line">
            {row.items.map((item) => <ReturnItemRow key={item.id} row={row} item={item} reload={reload} />)}
          </div>
        ) : null}

        {/* Any recorded step changes one of these, so the form starts afresh on the next step (a reschedule included). */}
        {hasSteps ? <CaseActions key={[row.status, row.goodsStage, row.refundPaidAt, row.pickupScheduledFor, row.pickupSlot, row.pickupAssigneeName, row.pickupAttempts, row.kind, row.replacement?.refundOfferedAt, row.replacement?.order?.orderStatus, row.replacement?.order?.awaitingStock].join('|')} row={row} isSuperAdmin={isSuperAdmin} reload={reload} /> : null}

        <details className="group text-sm">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-semibold text-primary">
            <Icon name="chevronRight" className="h-3.5 w-3.5 transition-transform group-open:rotate-90" />
            Action history ({row.events.length})
          </summary>
          <ol className="mt-3 space-y-3 border-l-2 border-line pl-4">
            {row.events.map((event) => (
              <li key={event.id} className="relative">
                <span aria-hidden="true" className="absolute -left-[1.4rem] top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-surface" />
                <p className="text-sm font-medium text-fg">{event.action === 'REQUEST' && event.actor === 'CUSTOMER' ? 'Requested by the customer in the app' : (EVENT_TEXT[event.action] ?? event.action)}</p>
                <p className="text-[11px] text-muted">
                  {event.actor === 'CUSTOMER'
                    ? `${event.adminName} (customer) · ${formatDateTime(event.createdAt)}`
                    : event.performedByName && event.performedByName !== event.adminName
                    ? `${event.performedByName} · ${formatDateTime(event.performedAt ?? event.createdAt)} · recorded by ${event.adminName}`
                    : `${event.adminName} · ${formatDateTime(event.performedAt ?? event.createdAt)}`}
                </p>
                {event.note ? <p className="mt-0.5 whitespace-pre-wrap break-words text-xs text-muted">{event.note}</p> : null}
              </li>
            ))}
          </ol>
        </details>
      </div>
    </section>
  );
}

/** Why the case exists: the customer's own reason from the app, or the note the shop wrote when opening it. */
function CaseReason({ row }) {
  if (row.requestedBy !== 'CUSTOMER') {
    return <blockquote className="whitespace-pre-wrap break-words rounded-lg border-l-4 border-line bg-bg px-3 py-2 text-sm text-fg">{row.reason}</blockquote>;
  }
  return (
    <div className="rounded-lg border-l-4 border-primary/50 bg-bg px-3 py-2 text-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Customer’s reason, from the app</p>
      <p className="font-medium text-fg">{customerReasonLabel(row.customerReason)}</p>
      {row.customerDetails ? <p className="mt-0.5 whitespace-pre-wrap break-words text-fg">“{row.customerDetails}”</p> : null}
      {row.requestedAmountPaise > 0 ? (
        <p className="mt-1 text-[11px] text-muted">
          DoorKart worked out the amount asked for from what the customer paid
          {row.deliveryRefundPaise > 0 ? `, including the ${formatCurrency(row.deliveryRefundPaise)} delivery charge` : ''}. You can approve less after checking the items.
        </p>
      ) : null}
    </div>
  );
}

function Amount({ label, value, strong }) {
  return (
    <div>
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={cn('tabular-nums', strong ? 'text-sm font-bold text-fg' : 'text-sm text-fg')}>{formatCurrency(value)}</p>
    </div>
  );
}

/**
 * True for an ordinary product line. The backend gives every line component rows; an ordinary line has exactly one,
 * for the product itself, which only adds noise when listed. Packs and combos list their contents.
 */
const plainLine = (item) => item.components?.length === 1 && item.components[0].productId === item.orderItem.productId;

/** One returned line: what came back, what can be sold again, and whether it is back in stock. */
function ReturnItemRow({ row, item, reload }) {
  const received = Boolean(row.receivedAt);
  const pack = item.components?.length > 0 && !plainLine(item);
  // For an ordinary line the condition is typed against its one component.
  const condition = (plainLine(item) && item.components[0].conditionNote) || item.conditionNote;
  const sellable = item.components?.length ? item.components.some((component) => component.sellableQuantity > 0) : item.sellableQuantity > 0;
  const canRestock = received && !item.restockedAt && sellable;
  const notSellable = item.receivedQuantity - item.sellableQuantity;
  return (
    <div className="border-b border-line px-3 py-2.5 text-sm last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-fg">{item.orderItem.productName} <span className="text-muted">× {item.quantity}</span>{item.orderItem.replacementGeneration > 0 ? <span className="text-xs font-normal text-muted"> · the replacement from {item.orderItem.order.orderNumber}</span> : null}</p>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={!received ? 'neutral' : item.receivedQuantity < item.quantity ? 'warning' : 'success'}>
            {!received ? 'Not received yet' : item.receivedQuantity < item.quantity ? `Received ${item.receivedQuantity} of ${item.quantity}` : `Received ${item.receivedQuantity}`}
          </Badge>
          {received ? <Badge tone={item.sellableQuantity > 0 ? 'info' : 'neutral'}>Sellable {item.sellableQuantity}</Badge> : null}
          {received && notSellable > 0 && !pack ? <Badge tone="neutral">Not sellable {notSellable}</Badge> : null}
          {item.restockedAt ? <Badge tone="success">Restocked</Badge> : null}
        </div>
      </div>
      {pack ? (
        <ul className="mt-1 space-y-0.5 text-xs text-muted">
          {item.components.map((component) => (
            <li key={component.id}>
              {component.productName}: {component.quantity} {component.quantity === 1 ? 'unit' : 'units'} → {component.sellableQuantity} sellable
              {component.conditionNote ? ` · ${component.conditionNote}` : ''}
            </li>
          ))}
        </ul>
      ) : null}
      {condition ? <p className="mt-1 text-xs text-muted">Condition: {condition}</p> : null}
      {canRestock ? <RestockAction row={row} itemId={item.id} reload={reload} /> : null}
    </div>
  );
}

/**
 * The step a case is waiting for, and the other steps the shop may take instead. "BROUGHT_IN" is the
 * inspection step started from the shop counter, when the customer brings the goods back themselves.
 */
function caseOptions(row, isSuperAdmin) {
  if (row.kind === 'REPLACEMENT') return replacementOptions(row, { isSuperAdmin });
  if (row.status === 'REQUESTED') return { main: 'APPROVE', others: ['REJECT'] };
  if (row.kind === 'REFUND_ONLY') return { main: refundOwed(row) ? 'PAY_REFUND' : null, others: ['REJECT'] };
  if (row.goodsStage === 'WAITING') return { main: 'SCHEDULE_PICKUP', others: ['PICK_UP', 'BROUGHT_IN', 'REJECT'] };
  if (row.goodsStage === 'PICKUP_SCHEDULED') return { main: 'PICK_UP', others: ['PICKUP_FAILED', 'SCHEDULE_PICKUP', 'BROUGHT_IN', 'REJECT'] };
  if (row.goodsStage === 'PICKED_UP') return { main: 'RECEIVE', others: [] };
  return { main: refundOwed(row) ? 'PAY_REFUND' : null, others: [] };
}

/** The title of each step as the next thing to do, and its shorter name as an alternative. */
const STEP_COPY = {
  APPROVE: { title: 'Approve this request', other: 'Approve' },
  REJECT: { title: 'Reject this case', other: 'Reject' },
  SCHEDULE_PICKUP: { title: 'Plan the pickup', other: 'Reschedule' },
  PICK_UP: { title: 'Record the pickup', other: 'Already picked up' },
  PICKUP_FAILED: { title: 'Record a missed pickup', other: 'Pickup missed' },
  RECEIVE: { title: 'Inspect the returned goods', other: 'Inspect' },
  BROUGHT_IN: { title: 'Customer brought the goods to the shop', other: 'Customer brought it in' },
  PAY_REFUND: { title: 'Hand the refund back', other: 'Pay refund' },
  APPROVE_REPLACEMENT: { title: 'Replace it', other: 'Replace it' },
  RESERVE_STOCK: { title: 'Keep stock aside for this replacement', other: 'Keep stock aside' },
  WAIT_FOR_STOCK: { title: 'Let this replacement wait for stock', other: 'Wait for stock' },
  OFFER_REFUND: { title: 'Offer a refund instead', other: 'Offer a refund' },
  CONVERT_TO_REFUND: { title: 'Give a refund instead of a replacement', other: 'Customer wants a refund' },
  CLOSE_WITHOUT_REPLACEMENT: { title: 'Close without a replacement', other: 'Nothing wrong with it' },
  UNDO_SWAP: { title: 'Undo what was recorded at the door', other: 'Recorded by mistake?' },
};
/** Steps that end the case with nothing for the customer. */
const NEGATIVE = ['REJECT', 'CLOSE_WITHOUT_REPLACEMENT'];
/** A sensible note for factual steps, so a quick step needs no typing; it can still be changed. */
const DEFAULT_NOTE = {
  SCHEDULE_PICKUP: 'Pickup arranged with the customer',
  PICK_UP: 'Goods collected from the customer',
  RECEIVE: 'Inspected at the shop',
  BROUGHT_IN: 'Customer brought the goods to the shop',
  PAY_REFUND: 'Cash refund handed back',
  RESERVE_STOCK: 'Good item kept aside at the shop',
  OFFER_REFUND: 'Refund offered to the customer',
  CONVERT_TO_REFUND: 'Customer agreed to a refund on the phone',
};

/** The case's next step as one form, with the other allowed steps offered beside it. */
function CaseActions({ row, isSuperAdmin, reload }) {
  const toast = useToast();
  const options = caseOptions(row, isSuperAdmin);
  // The planned rider is the likely "who" for a pickup; a refund at the shop defaults to whoever records it.
  const defaultWho = (step) => (step === 'PICK_UP' || step === 'PICKUP_FAILED' ? (row.pickupAssigneeName ?? '') : '');
  // A replacement that moves on in its own order has no main step: its other steps are only offered.
  const replacing = row.kind === 'REPLACEMENT';
  const [action, setActionState] = useState(options.main ?? (replacing ? null : options.others[0]) ?? null);
  const [note, setNote] = useState(DEFAULT_NOTE[action] ?? '');
  const [amount, setAmount] = useState(paiseToRupeeInput(row.requestedAmountPaise));
  const [replacementMode, setReplacementMode] = useState('SWAP');
  const [timing, setTiming] = useState('AFTER_INSPECTION');
  const [pickupDate, setPickupDate] = useState(shopDay(0));
  const [slot, setSlot] = useState(row.pickupSlot ?? '');
  const [assignee, setAssignee] = useState(row.pickupRider ? '' : (row.pickupAssigneeName ?? ''));
  // A rider account (with history), "someone else" by name, or nobody yet.
  const [riderChoice, setRiderChoice] = useState(row.pickupRider?.id ?? (row.pickupAssigneeName ? OTHER_PERSON : NO_ONE));
  const riders = useApiQuery('riders', fetchRiders);
  const [who, setWho] = useState(() => defaultWho(options.main ?? options.others[0] ?? null));
  const [when, setWhen] = useState('');
  const [receipt, setReceipt] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [inspection, setInspection] = useState({});
  const [refund, setRefund] = useState(paiseToRupeeInput(row.approvedAmountPaise ?? 0));
  // What the customer is told when a case is rejected; the note below stays with staff.
  const [customerReason, setCustomerReason] = useState('');
  const refundInstead = action === 'OFFER_REFUND' || action === 'CONVERT_TO_REFUND';
  const quote = useApiQuery(`refund-quote:${row.id}:${refundInstead}`, () => (refundInstead ? fetchRefundQuote(row.id) : Promise.resolve(null)));
  const mutation = useReturnMutation((body) => returnAction(row.id, body), () => {
    toast.success('Case updated.');
    reload();
  });
  if (!action && options.others.length === 0) return null;

  const setAction = (next) => {
    setActionState(next);
    setNote(DEFAULT_NOTE[next] ?? '');
    setWho(defaultWho(next));
    setConfirmed(false);
  };
  const movingRider = Boolean(row.pickupRider) && riderChoice !== row.pickupRider.id;
  const activeRiders = (riders.data ?? []).filter((rider) => rider.isActive);
  const riderOptions = [
    { value: NO_ONE, label: 'Not decided yet' },
    ...activeRiders.map((rider) => ({ value: rider.id, label: `${rider.name} · ${rider.openPickups} pickups` })),
    { value: OTHER_PERSON, label: 'Someone else (type a name)' },
  ];
  const chooseRider = (value) => {
    setRiderChoice(value);
    // Moving away from a rider needs a real reason, not the default note.
    if (row.pickupRider && value !== row.pickupRider.id && note === DEFAULT_NOTE.SCHEDULE_PICKUP) setNote('');
  };
  const amountPaise = row.approvedAmountPaise ?? 0;
  const paysAtDoor = row.refundTiming === 'AT_PICKUP' && amountPaise > 0 && !row.refundPaidAt;
  const inspecting = action === 'RECEIVE' || action === 'BROUGHT_IN';
  const canLowerRefund = inspecting && row.kind === 'RETURN_REFUND' && !row.refundPaidAt;
  const doorstep = action === 'PICK_UP' || action === 'PICKUP_FAILED' || action === 'PAY_REFUND';

  const received = (item) => Math.min(item.quantity, Math.max(0, Number(inspection[item.id]?.received ?? item.quantity) || 0));
  const setUnit = (id, changes) => setInspection((old) => ({ ...old, [id]: { ...old[id], ...changes } }));
  const receivedValue = row.items.reduce((sum, item) => sum + received(item) * item.orderItem.unitPricePaise, 0);
  const partial = row.items.some((item) => received(item) < item.quantity);

  const doneBy = () => ({
    ...(who.trim().length >= 2 ? { performedByName: who.trim() } : {}),
    ...(when ? { performedAt: (parseLocalInput(when) ?? new Date()).toISOString() } : {}),
  });
  const buildBody = () => {
    const base = { requestId: randomId(), note };
    switch (action) {
      case 'APPROVE': {
        const paise = row.kind === 'RETURN_ONLY' ? 0 : parseRupeesToPaise(amount);
        if (paise === null) throw new ApiError('VALIDATION_ERROR', 'Enter a valid amount in rupees.');
        return { ...base, action, approvedAmountPaise: paise, ...(row.kind === 'RETURN_REFUND' ? { refundTiming: timing } : {}) };
      }
      case 'SCHEDULE_PICKUP': {
        if (!pickupDate) throw new ApiError('VALIDATION_ERROR', 'Choose the pickup day.');
        if (movingRider && note.trim().length < 5) throw new ApiError('VALIDATION_ERROR', 'Say why the pickup moves from its rider (at least 5 characters).');
        const byName = riderChoice === OTHER_PERSON && assignee.trim().length >= 2 ? { assigneeName: assignee.trim() } : {};
        const rider = riderChoice !== OTHER_PERSON && riderChoice !== NO_ONE ? { riderId: riderChoice } : row.pickupRider ? { riderId: null } : {};
        return { ...base, action, pickupDate, ...(slot.trim().length >= 2 ? { pickupSlot: slot.trim() } : {}), ...byName, ...rider };
      }
      case 'PICK_UP':
        return { ...base, action, ...doneBy(), ...(paysAtDoor ? { payoutReference: receipt } : {}) };
      case 'PICKUP_FAILED':
        return { ...base, action, ...doneBy() };
      case 'APPROVE_REPLACEMENT':
        return { ...base, action, mode: replacementMode };
      case 'RESERVE_STOCK':
      case 'WAIT_FOR_STOCK':
      case 'OFFER_REFUND':
      case 'UNDO_SWAP':
        return { ...base, action };
      case 'CONVERT_TO_REFUND':
        return { ...base, action, amountPaise: quote.data.refundPaise };
      case 'CLOSE_WITHOUT_REPLACEMENT':
        return { ...base, action, customerReason: customerReason.trim() };
      case 'PAY_REFUND':
        return { ...base, action, payoutReference: receipt, ...doneBy() };
      case 'RECEIVE':
      case 'BROUGHT_IN': {
        let lowered;
        if (canLowerRefund) {
          lowered = parseRupeesToPaise(refund);
          if (lowered === null) throw new ApiError('VALIDATION_ERROR', 'Enter the refund to pay in rupees.');
        }
        return {
          ...base,
          action: 'RECEIVE',
          ...(canLowerRefund && lowered !== amountPaise ? { approvedAmountPaise: lowered } : {}),
          items: row.items.map((item) => ({
            itemId: item.id,
            receivedQuantity: received(item),
            sellableQuantity: Math.min(received(item), Number(inspection[item.id]?.sellable ?? 0) || 0),
            conditionNote: (
              inspection[item.id]?.condition ||
              (item.components ?? []).map((component) => inspection[component.id]?.condition?.trim()).filter(Boolean).join('; ') ||
              (received(item) === 0 ? 'Not handed back' : note)
            ).slice(0, 1000),
            ...(item.components?.length
              ? { components: item.components.map((component) => ({ componentId: component.id, sellableQuantity: Number(inspection[component.id]?.sellable ?? 0) || 0, conditionNote: inspection[component.id]?.condition || 'Checked' })) }
              : {}),
          })),
        };
      }
      default:
        return { ...base, action: 'REJECT', ...(customerReason.trim() ? { customerReason: customerReason.trim() } : {}) };
    }
  };

  const submitLabel = {
    APPROVE: row.kind === 'RETURN_ONLY' ? 'Approve return' : 'Approve refund',
    REJECT: 'Reject case',
    SCHEDULE_PICKUP: row.goodsStage === 'PICKUP_SCHEDULED' ? 'Save new plan' : 'Plan pickup',
    PICK_UP: paysAtDoor ? 'Record pickup and refund' : 'Record pickup',
    PICKUP_FAILED: 'Record missed pickup',
    RECEIVE: 'Save inspection',
    BROUGHT_IN: 'Save inspection',
    PAY_REFUND: 'Record refund paid',
    APPROVE_REPLACEMENT: 'Approve replacement',
    RESERVE_STOCK: 'Keep stock aside',
    WAIT_FOR_STOCK: 'Wait for stock',
    OFFER_REFUND: 'Send the offer',
    CONVERT_TO_REFUND: 'Change to a refund',
    CLOSE_WITHOUT_REPLACEMENT: 'Close the case',
    UNDO_SWAP: 'Undo it',
  }[action];
  const negative = NEGATIVE.includes(action);
  const others = [options.main, ...options.others].filter((option) => option && option !== action);

  const chooser = others.length > 0 ? (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] text-muted">{action ? 'Or:' : 'You can also:'}</span>
      {others.map((option) => (
        <button
          key={option}
          type="button"
          disabled={mutation.frozen}
          onClick={() => setAction(option)}
          className={cn(
            'rounded-full border bg-surface px-2.5 py-0.5 text-xs font-medium disabled:opacity-50',
            NEGATIVE.includes(option) ? 'border-danger/30 text-danger hover:bg-danger-soft' : 'border-line text-fg hover:border-primary hover:text-primary'
          )}>
          {option === options.main ? `Back to: ${STEP_COPY[option].title.toLowerCase()}` : option === 'SCHEDULE_PICKUP' && row.goodsStage === 'WAITING' ? 'Plan the pickup' : STEP_COPY[option].other}
        </button>
      ))}
      {action && !options.main ? (
        <button type="button" disabled={mutation.frozen} onClick={() => setAction(null)} className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-fg hover:border-primary hover:text-primary disabled:opacity-50">Not now</button>
      ) : null}
    </div>
  ) : null;

  if (!action) {
    return (
      <div className="space-y-2 rounded-xl border border-primary/30 bg-primary-soft/20 p-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-fg">
          <Icon name="arrowRight" className="h-4 w-4 text-primary" />
          <span>{replacementInOrder(row)} <Link href={`/orders/${row.replacement.order.id}`} className="text-primary hover:underline">{row.replacement.order.orderNumber}</Link>.</span>
        </p>
        {chooser}
      </div>
    );
  }

  return (
    <form
      className={cn('rounded-xl border p-3', negative ? 'border-danger/40 bg-danger-soft/30' : 'border-primary/30 bg-primary-soft/20')}
      onSubmit={(event) => {
        event.preventDefault();
        void mutation.submit(buildBody);
      }}>
      <div className="mb-3 space-y-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-fg">
          <Icon name={negative ? 'close' : 'arrowRight'} className={cn('h-4 w-4', negative ? 'text-danger' : 'text-primary')} />
          {action === 'SCHEDULE_PICKUP' && row.goodsStage === 'PICKUP_SCHEDULED' ? 'Plan the pickup again' : STEP_COPY[action].title}
        </p>
        {chooser}
      </div>

      <fieldset disabled={mutation.frozen} className="space-y-3">
        {action === 'APPROVE' ? <ApproveFields row={row} amount={amount} setAmount={setAmount} timing={timing} setTiming={setTiming} /> : null}

        {action === 'APPROVE_REPLACEMENT' ? <ApproveReplacementFields row={row} mode={replacementMode} setMode={setReplacementMode} /> : null}
        {action === 'UNDO_SWAP' ? <UndoFields row={row} /> : null}
        {refundInstead ? <RefundInsteadFields action={action} quote={quote} confirmed={confirmed} setConfirmed={setConfirmed} /> : null}
        {action === 'RESERVE_STOCK' ? (
          <p className="text-xs text-muted">Keeps enough of your free stock for this replacement, so nobody else can buy it. Stock of other orders is never taken. If there is not enough yet, nothing changes.</p>
        ) : null}
        {action === 'WAIT_FOR_STOCK' ? (
          <p className="text-xs text-muted">The item kept aside goes back on sale and the customer is told that the replacement is waiting for stock. Use this when the good item turns out to be missing or broken too.</p>
        ) : null}

        {action === 'SCHEDULE_PICKUP' || action === 'PICK_UP' ? <PickupAddress order={row.order} /> : null}

        {action === 'SCHEDULE_PICKUP' ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <DatePicker label="Pickup day" value={pickupDate} onChange={setPickupDate} min={shopDay(0)} clearable={false} placeholder="Choose a day" />
              <Dropdown label="Who goes?" value={riderChoice} options={riderOptions} onChange={chooseRider} />
            </div>
            {riderChoice === OTHER_PERSON ? (
              <TextField label="Their name" placeholder="e.g. Shop helper" maxLength={80} value={assignee} onChange={(event) => setAssignee(event.target.value)} />
            ) : null}
            <div>
              <TextField label="Time (optional)" placeholder="e.g. 4–6 pm" maxLength={40} value={slot} onChange={(event) => setSlot(event.target.value)} />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {SLOTS.map((text) => (
                  <Chip key={text} active={slot === text} onClick={() => setSlot(slot === text ? '' : text)}>{text}</Chip>
                ))}
              </div>
            </div>
            <p className="text-xs text-muted">The customer is told the day and time if a “Pickup scheduled” notification is set up.</p>
          </>
        ) : null}

        {doorstep ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={action === 'PAY_REFUND' ? 'Handed back by (optional)' : 'Who went? (optional)'}
              placeholder="Leave empty if it was you"
              maxLength={80}
              value={who}
              onChange={(event) => setWho(event.target.value)}
            />
            <DateTimePicker label="When (optional)" value={when} onChange={setWhen} min={row.order.deliveredAt ? toLocalInput(new Date(row.order.deliveredAt)) : undefined} max={toLocalInput(new Date())} placeholder="Just now" hint="Set it when recording this later." />
          </div>
        ) : null}

        {action === 'PICK_UP' && paysAtDoor ? <RefundReceipt amountPaise={amountPaise} where="at the door" receipt={receipt} setReceipt={setReceipt} confirmed={confirmed} setConfirmed={setConfirmed} /> : null}
        {action === 'PAY_REFUND' ? <RefundReceipt amountPaise={amountPaise} where="" receipt={receipt} setReceipt={setReceipt} confirmed={confirmed} setConfirmed={setConfirmed} /> : null}

        {inspecting ? (
          <>
            <p className="text-xs text-muted">
              Count what came back and check it. Say how many can be sold again; nothing is added to stock until you restock it.
              {!replacing ? '' : row.replacement?.replacedAt
                ? ' The customer already has the replacement, so every faulty item must be here. If one is missing, find it, or ask a super admin to undo the swap.'
                : ' Every item to be replaced must be here. If one is missing, or nothing is wrong, close the case without a replacement instead.'}
            </p>
            <div className="space-y-2">
              {row.items.map((item) => (
                <InspectItem key={item.id} item={item} received={received(item)} inspection={inspection} setUnit={setUnit} />
              ))}
            </div>
            {canLowerRefund ? (
              <div>
                <TextField
                  label="Refund to pay (₹)"
                  inputMode="decimal"
                  required
                  value={refund}
                  onChange={(event) => setRefund(event.target.value)}
                  hint={`Approved ${formatCurrency(amountPaise)}. Lower it if less came back or the goods were damaged; it cannot go up.`}
                />
                {partial && receivedValue < amountPaise ? (
                  <div className="mt-1.5">
                    <Chip onClick={() => setRefund(paiseToRupeeInput(receivedValue))}>Value of what came back {formatCurrency(receivedValue)}</Chip>
                  </div>
                ) : null}
              </div>
            ) : null}
            {row.kind === 'RETURN_REFUND' && row.refundPaidAt ? (
              <p className="flex items-center gap-2 text-xs text-muted">
                <Icon name="info" className="h-3.5 w-3.5" /> {formatCurrency(amountPaise)} was already handed back at the door, so the refund cannot change.
              </p>
            ) : null}
            <CheckboxField label="Every unit counted above was physically received and inspected." checked={confirmed} required onChange={(event) => setConfirmed(event.target.checked)} />
          </>
        ) : null}

        {action === 'PICKUP_FAILED' ? (
          <div className="flex flex-wrap gap-1.5">
            {MISSED_REASONS.map((text) => (
              <Chip key={text} active={note === text} onClick={() => setNote(text)}>{text}</Chip>
            ))}
          </div>
        ) : null}

        {action === 'CLOSE_WITHOUT_REPLACEMENT' ? (
          <p className="text-xs text-muted">For an item that turned out fine. Give it back to the customer: it is not added to your stock. The replacement is cancelled and its stock goes back on sale.</p>
        ) : null}
        {negative ? (
          <div>
            <TextArea
              label={action === 'REJECT' ? 'Reason shown to the customer (optional)' : 'Reason shown to the customer'}
              required={action !== 'REJECT'}
              rows={2}
              minLength={5}
              maxLength={300}
              placeholder="e.g. The item has been used, so it cannot be returned."
              hint={`Shown in the app and in the “${replacing ? 'Replacement not accepted' : 'Return rejected'}” notification. Plain text, no links.`}
              value={customerReason}
              onChange={(event) => setCustomerReason(event.target.value)}
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {(replacing ? NOT_REPLACED_REASONS : CUSTOMER_REJECT_REASONS).map((text) => (
                <Chip key={text} active={customerReason === text} onClick={() => setCustomerReason(customerReason === text ? '' : text)}>{text}</Chip>
              ))}
            </div>
          </div>
        ) : null}

        <TextArea
          label={negative ? `Why is it ${action === 'REJECT' ? 'rejected' : 'closed'}? (staff only)` : action === 'PICKUP_FAILED' ? 'What happened?' : action === 'SCHEDULE_PICKUP' && movingRider ? `Why is it moving from ${row.pickupRider.name}?` : action === 'UNDO_SWAP' ? 'What went wrong?' : 'Note for the record'}
          hint={negative ? 'Kept in the case history for staff. Never shown to the customer.' : undefined}
          rows={2}
          minLength={action === 'UNDO_SWAP' ? 5 : 3}
          maxLength={action === 'UNDO_SWAP' ? 300 : 1000}
          required
          placeholder={action === 'UNDO_SWAP' ? 'e.g. Tapped on the wrong order' : action === 'REJECT' ? 'e.g. Asked after the return window' : action === 'PICKUP_FAILED' ? 'e.g. Customer not at home' : 'e.g. Checked with the customer'}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </fieldset>
      {mutation.error ? <p role="alert" className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{mutation.error}</p> : null}
      <div className="mt-3 flex justify-end">
        <Button type="submit" variant={negative ? 'danger' : 'primary'} loading={mutation.busy} disabled={refundInstead && !quote.data}>
          {mutation.uncertain ? 'Retry the same recording' : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function ApproveFields({ row, amount, setAmount, timing, setTiming }) {
  if (row.kind === 'RETURN_ONLY') return <p className="text-xs text-muted">No money changes hands; approving lets the goods come back.</p>;
  return (
    <>
      <TextField
        label="Approved refund (₹)"
        inputMode="decimal"
        required
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
        hint={`Up to ${formatCurrency(row.requestedAmountPaise)} requested, and only from cash already collected.`}
      />
      {row.kind === 'RETURN_REFUND' ? (
        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">When is the cash handed back?</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              { value: 'AFTER_INSPECTION', title: 'After inspection at the shop', text: 'Safer: the goods are checked before any cash goes back.' },
              { value: 'AT_PICKUP', title: 'At the door during pickup', text: 'The rider checks the goods and hands the cash back on the spot.' },
            ].map((option) => (
              <label key={option.value} className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl border bg-surface p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40', timing === option.value ? 'border-primary bg-primary-soft/40' : 'border-line hover:bg-bg')}>
                <input type="radio" name={`refund-timing-${row.id}`} value={option.value} checked={timing === option.value} onChange={() => setTiming(option.value)} className="mt-0.5 accent-[var(--color-primary)]" />
                <span>
                  <span className="block text-sm font-semibold text-fg">{option.title}</span>
                  <span className="block text-xs text-muted">{option.text}</span>
                </span>
              </label>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}

/** The delivery address snapshot of the order, where the goods are collected from. */
function PickupAddress({ order }) {
  const line = [order.addressLine1, order.addressLine2, landmarkText(order.landmark), order.area, `${order.city} - ${order.pincode}`].filter(Boolean).join(', ');
  return (
    <div className="flex items-start gap-2 rounded-lg bg-surface px-3 py-2 text-sm ring-1 ring-line">
      <Icon name="location" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <div className="min-w-0">
        <p className="font-medium text-fg">{order.customerName} · <a href={`tel:${order.customerPhone}`} className="text-primary hover:underline">{order.customerPhone}</a></p>
        <p className="text-xs text-muted">{line}</p>
      </div>
    </div>
  );
}

function RefundReceipt({ amountPaise, where, receipt, setReceipt, confirmed, setConfirmed }) {
  return (
    <>
      <p className="rounded-lg bg-surface px-3 py-2 text-sm text-fg ring-1 ring-line">
        Hand <strong>{formatCurrency(amountPaise)}</strong> back in cash{where ? ` ${where}` : ''}, then record its receipt here.
      </p>
      <TextField label="Receipt or reference number" placeholder="e.g. RCPT-1042" minLength={3} maxLength={100} required value={receipt} onChange={(event) => setReceipt(event.target.value)} hint="Must be unique. It is saved in capitals." />
      <CheckboxField label="The customer received this cash. This only records the payout; it does not send money." checked={confirmed} required onChange={(event) => setConfirmed(event.target.checked)} />
    </>
  );
}

/** One case line at inspection: how many came back, then each unit's condition and what can be sold again. */
function InspectItem({ item, received, inspection, setUnit }) {
  const units = item.components?.length
    ? item.components.map((component) => ({ id: component.id, label: component.productName, max: (component.quantity / item.quantity) * received }))
    : [{ id: item.id, label: item.orderItem.productName, max: received }];
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-fg">{item.orderItem.productName}{item.orderItem.packLabel ? <span className="text-muted"> · {item.orderItem.packLabel}</span> : null}</p>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted">Came back</span>
          <Stepper
            label={`${item.orderItem.productName} received`}
            value={received}
            max={item.quantity}
            onChange={(value) => setUnit(item.id, { received: String(value) })}
          />
          <span className="text-xs text-muted">of {item.quantity}</span>
        </div>
      </div>
      {received === 0 ? (
        <p className="text-xs text-muted">Nothing of this line came back; it stays returnable later.</p>
      ) : (
        units.map((unit) => (
          <div key={unit.id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <TextField
              label={`${unit.label}: condition`}
              placeholder="e.g. Unopened, box dented"
              minLength={3}
              maxLength={1000}
              required
              value={inspection[unit.id]?.condition ?? ''}
              onChange={(event) => setUnit(unit.id, { condition: event.target.value })}
            />
            <TextField
              label={`Sellable (of ${unit.max})`}
              type="number"
              min={0}
              max={unit.max}
              step={1}
              required
              value={inspection[unit.id]?.sellable ?? '0'}
              onChange={(event) => setUnit(unit.id, { sellable: event.target.value })}
            />
          </div>
        ))
      )}
    </div>
  );
}

function Stepper({ label, value, max, onChange }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" aria-label="One less" disabled={value <= 0} onClick={() => onChange(value - 1)} className="flex h-8 w-8 items-center justify-center rounded-md border border-line hover:bg-bg disabled:opacity-40">
        <Icon name="minus" className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        min={0}
        max={max}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Math.min(max, Math.max(0, Number(event.target.value) || 0)))}
        className="h-8 w-12 rounded-md border border-line bg-surface text-center text-sm tabular-nums"
      />
      <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)} className="flex h-8 w-8 items-center justify-center rounded-md border border-line hover:bg-bg disabled:opacity-40">
        <Icon name="plus" className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('rounded-full border px-2.5 py-0.5 text-xs font-medium', active ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface text-fg hover:border-primary hover:text-primary')}>
      {children}
    </button>
  );
}

function RestockAction({ row, itemId, reload }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [confirm, setConfirm] = useState(false);
  const mutation = useReturnMutation((body) => returnAction(row.id, body), reload);
  if (!open) {
    return (
      <Button size="sm" className="mt-2" onClick={() => setOpen(true)}>
        <Icon name="inventory" className="h-3.5 w-3.5" /> Restock sellable units
      </Button>
    );
  }
  return (
    <form
      className="mt-2 space-y-2 rounded-lg bg-bg p-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        void mutation.submit(() => ({ requestId: randomId(), action: 'RESTOCK', itemId, note }));
      }}>
      <fieldset disabled={mutation.frozen} className="space-y-2">
        <TextField label="Restocking note" placeholder="e.g. Back on shelf B2" required minLength={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
        <CheckboxField label="Add these inspected sellable units to available stock (once)." required checked={confirm} onChange={(event) => setConfirm(event.target.checked)} />
      </fieldset>
      {mutation.error ? <p role="alert" className="text-sm text-danger">{mutation.error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="primary" loading={mutation.busy}>{mutation.uncertain ? 'Retry the same restock' : 'Restock'}</Button>
        <Button size="sm" disabled={mutation.frozen} onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}

/** Records a new case: what kind, which goods, how much, and why. */
function CreateReturnForm({ data, onSaved }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('RETURN_REFUND');
  const [fault, setFault] = useState('');
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [quantities, setQuantities] = useState({});
  const mutation = useReturnMutation(createReturn, () => {
    toast.success('Request recorded. Review it before approving.');
    setOpen(false);
    setFault('');
    setReason('');
    setAmount('');
    setQuantities({});
    onSaved();
  });

  if (!open) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-line px-4 py-3">
        <p className="text-sm text-muted">Something wrong with this order? Record what the customer asked for.</p>
        <Button variant="primary" onClick={() => setOpen(true)}>
          <Icon name="plus" className="h-4 w-4" /> Record a return, refund or replacement
        </Button>
      </div>
    );
  }

  // The server counts what the customer no longer has, also over replaced items.
  const eligible = (item) => Math.max(0, item.quantity - item.givenBack);
  const qty = (item) => Math.min(eligible(item), Math.max(0, Number(quantities[item.id] ?? 0) || 0));
  const setQty = (item, value) => setQuantities((old) => ({ ...old, [item.id]: String(Math.min(eligible(item), Math.max(0, value))) }));
  const itemsValue = data.order.items.reduce((sum, item) => sum + qty(item) * item.unitPricePaise, 0);
  const takesGoods = kind !== 'REFUND_ONLY';
  const replaces = kind === 'REPLACEMENT';
  const paysCash = kind !== 'RETURN_ONLY' && !replaces;
  const cashCollected = data.order.paymentStatus === 'COLLECTED';
  const refundable = data.order.grandTotalPaise - data.summary.completedRefundPaise;

  return (
    <form
      className="space-y-4 rounded-xl border border-primary/30 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void mutation.submit(() => {
          if (replaces && !fault) throw new ApiError('VALIDATION_ERROR', 'Choose what is wrong with the item.');
          const paise = paysCash ? parseRupeesToPaise(amount) : 0;
          if (paise === null || (paysCash && paise <= 0)) throw new ApiError('VALIDATION_ERROR', 'Enter a positive refund amount with at most two decimal places.');
          return {
            clientRequestId: randomId(),
            orderId: data.order.id,
            kind,
            reason,
            requestedAmountPaise: paise,
            ...(replaces ? { faultReason: fault } : {}),
            items: kind === 'REFUND_ONLY' ? [] : data.order.items.filter((item) => qty(item) > 0).map((item) => ({ orderItemId: item.id, quantity: qty(item) })),
          };
        });
      }}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-fg">Record a return, refund or replacement</p>
        <button type="button" disabled={mutation.frozen} onClick={() => setOpen(false)} aria-label="Close the form" className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-bg hover:text-fg">
          <Icon name="close" className="h-4 w-4" />
        </button>
      </div>

      {!cashCollected && paysCash ? (
        <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5" />
          Cash for this order is not recorded as collected yet. You can record the request now, but a refund can only be approved after collection.
        </p>
      ) : null}

      {!cashCollected && replaces ? (
        <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5" />
          This order is not fully paid yet. An item can only be replaced once the order is paid in full.
        </p>
      ) : null}

      <fieldset disabled={mutation.frozen} className="space-y-4">
        <div>
          <legend className="mb-1.5 text-sm font-medium text-fg">What does the customer want?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(RETURN_KIND_LABEL).map(([key, label]) => (
              <label key={key} className={cn('flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40', kind === key ? 'border-primary bg-primary-soft/40' : 'border-line hover:bg-bg')}>
                <input type="radio" name="return-kind" value={key} checked={kind === key} onChange={() => setKind(key)} className="sr-only" />
                <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', kind === key ? 'bg-primary text-on-primary' : 'bg-bg text-muted')}>
                  <Icon name={KIND_INFO[key].icon} className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-fg">{label}</span>
                  <span className="block text-xs text-muted">{KIND_INFO[key].text}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        {replaces ? (
          <div>
            <p className="mb-1.5 text-sm font-medium text-fg">What is wrong with it?</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(FAULT_REASON_LABEL).map(([key, label]) => (
                <Chip key={key} active={fault === key} onClick={() => setFault(key)}>{label}</Chip>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">Only for faulty items. When the customer simply changed their mind, use “Return and refund”. You can also change a replacement to a refund later.</p>
          </div>
        ) : null}

        {takesGoods ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-fg">{replaces ? 'Which items are faulty?' : 'Which items come back?'}</p>
              {replaces ? null : (
                <button type="button" onClick={() => setQuantities(Object.fromEntries(data.order.items.map((item) => [item.id, String(eligible(item))])))} className="text-xs font-semibold text-primary hover:underline">
                  Return everything
                </button>
              )}
            </div>
            <div className="overflow-hidden rounded-lg border border-line">
              {data.order.items.map((item) => {
                const max = eligible(item);
                return (
                  <div key={item.id} className="flex flex-wrap items-center gap-3 border-b border-line px-3 py-2 last:border-b-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-fg">{item.productName}{item.packLabel ? <span className="text-muted"> · {item.packLabel}</span> : null}</p>
                      <p className="text-xs text-muted">
                        {formatCurrency(item.unitPricePaise)} each · {max} of {item.quantity} can be {replaces ? 'replaced' : 'returned'}
                        {item.replacementGeneration > 0 ? ` · came as a replacement in ${item.orderNumber}` : ''}
                        {!replaces && item.isReturnable === false ? ' · bought as not returnable (customers cannot ask for it in the app)' : ''}
                        {replaces && !item.isReplaceable ? ' · sold without a replacement promise; you may still replace it' : ''}
                      </p>
                    </div>
                    <Stepper label={`Quantity of ${item.productName} to ${replaces ? 'replace' : 'return'}`} value={qty(item)} max={max} onChange={(value) => setQty(item, value)} />
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {paysCash ? (
          <div>
            <TextField
              label="Refund asked for (₹)"
              required
              inputMode="decimal"
              placeholder="e.g. 249"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              hint={`At most ${formatCurrency(refundable)}. A full refund may include the delivery charge.`}
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {takesGoods && itemsValue > 0 ? <Chip onClick={() => setAmount(paiseToRupeeInput(itemsValue))}>Items value {formatCurrency(itemsValue)}</Chip> : null}
              <Chip onClick={() => setAmount(paiseToRupeeInput(refundable))}>Full order {formatCurrency(refundable)}</Chip>
            </div>
          </div>
        ) : null}

        <div>
          <TextArea label="Reason" required rows={2} minLength={3} maxLength={1000} placeholder="What happened, in a few words" value={reason} onChange={(event) => setReason(event.target.value)} />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {QUICK_REASONS.filter((text) => !replaces || text !== 'Customer changed mind').map((text) => (
              <button key={text} type="button" onClick={() => setReason(text)} className="rounded-full bg-bg px-2.5 py-0.5 text-xs text-muted hover:bg-primary-soft hover:text-primary">
                {text}
              </button>
            ))}
          </div>
        </div>
      </fieldset>

      {mutation.error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{mutation.error}</p> : null}
      <div className="flex justify-end gap-2">
        <Button disabled={mutation.frozen} onClick={() => setOpen(false)}>Cancel</Button>
        <Button type="submit" variant="primary" loading={mutation.busy}>{mutation.uncertain ? 'Retry the same request' : 'Record request'}</Button>
      </div>
    </form>
  );
}
