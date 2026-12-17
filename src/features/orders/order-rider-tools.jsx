'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { getErrorMessage } from '@/services/api/api-error';
import { assignOrdersRider } from '@/services/api/riders-api';
import { randomId } from '@/utils/random-id';

/** Orders a rider can be given or moved away from (the server's ASSIGNABLE_ORDER_STATUSES). */
export const RIDER_ASSIGNABLE = ['PLACED', 'CONFIRMED', 'PACKED', 'OUT_FOR_DELIVERY'];
const NONE = 'none';

/** The orders list's "Rider" filter: any, none yet, or one rider (deactivated ones too, for old orders). */
export function RiderFilter({ value, riders, onChange }) {
  const options = [
    { value: '', label: 'Any rider' },
    { value: NONE, label: 'No rider yet' },
    ...riders.map((rider) => ({ value: rider.id, label: rider.isActive ? rider.name : `${rider.name} (inactive)` })),
  ];
  // A rider id from a saved link stays selectable even before the list arrives.
  if (value && !options.some((option) => option.value === value)) options.push({ value, label: 'Selected rider' });
  return <Dropdown label="Rider" className="w-full sm:w-44" value={value ?? ''} options={options} onChange={onChange} />;
}

/** The tick box beside an order number, for orders that can still be given to a rider. */
export function OrderSelectBox({ order, checked, onToggle }) {
  if (!RIDER_ASSIGNABLE.includes(order.orderStatus)) return null;
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={() => onToggle(order.id)}
      aria-label={`Select ${order.orderNumber}`}
      className="h-4 w-4 shrink-0 cursor-pointer accent-primary"
    />
  );
}

/**
 * Gives every ticked order to one rider in one go: all of them or none. Moving an order away from its current
 * rider needs a reason, which is kept in each order's rider history.
 */
export function BulkRiderBar({ selected, selectableCount, riders, onSelectAll, onClear, onDone }) {
  const toast = useToast();
  const active = riders.filter((rider) => rider.isActive);
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // The same retry key for the same request, a new one when anything in it changes.
  const [attempt, setAttempt] = useState({ payload: '', requestId: '' });

  const moving = selected.filter((order) => order.rider && order.rider.id !== (target === NONE ? null : target));
  const needsReason = target !== '' && moving.length > 0;
  const options = [
    { value: '', label: 'Choose a rider' },
    ...active.map((rider) => ({ value: rider.id, label: `${rider.name} · ${rider.openDeliveries} open` })),
    { value: NONE, label: 'No rider (take them back)' },
  ];

  const assign = async () => {
    if (!target) {
      setError('Choose who gets these orders.');
      return;
    }
    if (needsReason && reason.trim().length < 5) {
      setError(`${moving.length === 1 ? 'One order is' : `${moving.length} orders are`} moving away from a rider: say why (at least 5 characters).`);
      return;
    }
    const orderIds = selected.map((order) => order.id).sort();
    const body = { orderIds, riderId: target === NONE ? null : target, ...(reason.trim() ? { reason: reason.trim() } : {}) };
    const payload = JSON.stringify(body);
    const requestId = attempt.payload === payload ? attempt.requestId : randomId();
    setAttempt({ payload, requestId });
    setBusy(true);
    setError(null);
    try {
      await assignOrdersRider({ requestId, ...body });
      const name = active.find((rider) => rider.id === target)?.name;
      toast.success(target === NONE ? `${orderIds.length} ${orderIds.length === 1 ? 'order' : 'orders'} taken back from their riders.` : `${orderIds.length} ${orderIds.length === 1 ? 'order' : 'orders'} given to ${name}.`);
      onDone();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <div role="region" aria-label="Selected orders" className="mb-3 rounded-2xl border border-primary bg-primary-soft/40 p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-fg">
          <Icon name="rider" className="h-4 w-4 text-primary" />
          {selected.length} {selected.length === 1 ? 'order' : 'orders'} selected
        </p>
        {selected.length < selectableCount ? (
          <Button variant="ghost" onClick={onSelectAll}>Select all {selectableCount} open here</Button>
        ) : null}
        <Button variant="ghost" onClick={onClear} disabled={busy}>Clear</Button>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <Dropdown label="Give to" className="w-full sm:w-64" value={target} options={options} onChange={(value) => { setTarget(value); setError(null); }} />
        {needsReason ? (
          <TextField fieldClassName="w-full min-w-56 flex-1" label={`Why ${moving.length === 1 ? 'is one moving' : `are ${moving.length} moving`} from their rider?`} maxLength={300} placeholder="e.g. Ravi is off sick today" value={reason} onChange={(event) => setReason(event.target.value)} />
        ) : null}
        <Button variant="primary" loading={busy} onClick={assign}>{target === NONE ? 'Take back' : 'Assign'}</Button>
      </div>
      {error ? <p role="alert" className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
    </div>
  );
}
