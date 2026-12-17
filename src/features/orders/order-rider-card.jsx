'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dropdown } from '@/components/ui/dropdown';
import { TextArea } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { useAdmin } from '@/features/auth/auth-context';
import { useApiQuery } from '@/hooks/use-api-query';
import { ApiError, describeApiError } from '@/services/api/api-error';
import { assignOrderRider, fetchRiders } from '@/services/api/riders-api';
import { formatDateTime } from '@/utils/date';
import { randomId } from '@/utils/random-id';

const NONE = 'none';

/** Who delivers this order, the way to change it, and everyone who held it before. */
export function OrderRiderCard({ order, onChanged }) {
  const admin = useAdmin();
  const toast = useToast();
  const riders = useApiQuery('riders', fetchRiders);
  const current = order.rider?.id ?? NONE;
  const [choice, setChoice] = useState(current);
  const [reason, setReason] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // One retry key per change, kept until it succeeds, so a retried click cannot assign twice.
  const [requestId, setRequestId] = useState(randomId);

  const active = (riders.data ?? []).filter((rider) => rider.isActive);
  const changed = choice !== current;
  const needsReason = changed && current !== NONE;
  const options = [
    { value: NONE, label: 'No rider' },
    ...active.map((rider) => ({ value: rider.id, label: `${rider.name} · ${rider.openDeliveries} open` })),
    // Keep a deactivated current rider visible so the choice never looks empty.
    ...(order.rider && !active.some((rider) => rider.id === order.rider.id) ? [{ value: order.rider.id, label: `${order.rider.name} (inactive)` }] : []),
  ];

  const save = async () => {
    if (needsReason && reason.trim().length < 5) {
      setError('Say why it moves from its current rider (at least 5 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await assignOrderRider(order.id, { requestId, riderId: choice === NONE ? null : choice, ...(reason.trim() ? { reason: reason.trim() } : {}) });
      toast.success(choice === NONE ? 'Rider removed from this order.' : 'Rider assigned.');
      setReason('');
      setRequestId(randomId());
      onChanged();
    } catch (caught) {
      setError(caught instanceof ApiError ? describeApiError(caught) : 'The rider could not be changed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Rider">
      <div className="flex items-center gap-3 rounded-xl bg-bg px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Icon name="delivery" className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-fg">{order.rider ? order.rider.name : 'No rider yet'}</p>
          <p className="text-xs text-muted">{order.rider && order.riderAssignedAt ? `Since ${formatDateTime(order.riderAssignedAt)}` : 'Give this delivery to a rider when it is ready to go.'}</p>
        </div>
      </div>

      {order.canChangeRider ? (
        <div className="mt-4 space-y-3">
          {riders.status === 'success' && active.length === 0 ? (
            <p className="text-xs text-muted">
              No rider accounts yet.{' '}
              {admin.role === 'SUPER_ADMIN' ? <Link href="/staff" className="font-semibold text-primary hover:underline">Add one in Staff &amp; Access</Link> : 'A super admin can add one in Staff & Access.'}
            </p>
          ) : (
            <Dropdown label={order.rider ? 'Change rider' : 'Assign to'} value={choice} options={options} onChange={(value) => { setChoice(value); setError(null); }} />
          )}
          {needsReason ? (
            <TextArea label="Why is it moving?" rows={2} required minLength={5} maxLength={300} placeholder="e.g. Ravi is off sick today" value={reason} onChange={(event) => setReason(event.target.value)} />
          ) : null}
          {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
          {changed ? (
            <div className="flex justify-end gap-2">
              <Button disabled={busy} onClick={() => { setChoice(current); setReason(''); setError(null); }}>Cancel</Button>
              <Button variant="primary" loading={busy} onClick={save}>{choice === NONE ? 'Remove rider' : order.rider ? 'Move to this rider' : 'Assign rider'}</Button>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted">The order is finished, so its rider no longer changes.</p>
      )}

      {order.riderHistory?.length ? (
        <details className="group mt-4 text-sm">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-semibold text-primary">
            <Icon name="chevronRight" className="h-3.5 w-3.5 transition-transform group-open:rotate-90" />
            Rider history ({order.riderHistory.length})
          </summary>
          <ol className="mt-3 space-y-2.5 border-l-2 border-line pl-4">
            {order.riderHistory.map((entry) => (
              <li key={entry.id}>
                <p className="text-sm text-fg">
                  {entry.fromRider && entry.toRider
                    ? `${entry.fromRider.name} → ${entry.toRider.name}`
                    : entry.toRider
                      ? `Given to ${entry.toRider.name}`
                      : `Taken from ${entry.fromRider?.name ?? 'rider'}`}
                </p>
                <p className="text-[11px] text-muted">{entry.assignedByName} · {formatDateTime(entry.createdAt)}</p>
                {entry.reason ? <p className="text-xs text-muted">{entry.reason}</p> : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </Card>
  );
}
