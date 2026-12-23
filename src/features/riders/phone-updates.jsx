'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PasswordField, TextArea } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { Pagination, toPageSize } from '@/components/ui/pagination';
import { QueryView, TableSkeleton } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { useAdmin } from '@/features/auth/auth-context';
import { actionText, amountDifference, recordFirst, refusedBecause, RESOLUTION_LABEL, settleChoices } from '@/features/riders/phone-updates-model';
import { passwordFieldError } from '@/features/staff/password-confirm-dialog';
import { useApiQuery } from '@/hooks/use-api-query';
import { getErrorMessage, toApiError } from '@/services/api/api-error';
import { fetchSettlementMatches, fetchSettlements, settlePhoneUpdate } from '@/services/api/riders-api';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';
import { formatCurrency } from '@/utils/money';
import { randomId } from '@/utils/random-id';

const NONE = 'none';

/**
 * Money the rider says they took or paid, that the server refused to record from their phone. The shop records any
 * money in the usual way and then closes the update here. Closing never changes money. Nothing is shown for a rider
 * who never sent one.
 */
export function PhoneUpdates({ rider, onSettled }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(() => toPageSize(''));
  const [closing, setClosing] = useState(null);
  const query = useApiQuery(`rider-settlements:${rider.id}:${page}:${limit}`, (signal) => fetchSettlements(rider.id, { page, limit }, signal));
  if (query.data && query.data.open.length === 0 && query.data.settled.pagination.total === 0) return null;
  return (
    <section aria-labelledby="phone-updates-title" className="space-y-3">
      <div>
        <h2 id="phone-updates-title" className="text-lg font-bold text-fg">Updates from {rider.name}&apos;s phone</h2>
        <p className="text-sm text-muted">Cash {rider.name} reported that could not be recorded from the phone. Record any money first, then close the update here. Closing it never changes any money.</p>
      </div>
      <QueryView query={query} skeleton={<TableSkeleton rows={2} columns={4} />}>
        {(data) => (
          <div className="space-y-4">
            {data.open.length > 0 ? (
              <ul className="space-y-3">
                {data.open.map((update) => (
                  <li key={update.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-warning bg-surface p-4 shadow-sm">
                    <div className="min-w-0 space-y-1 text-sm">
                      <p className="flex flex-wrap items-center gap-2 font-semibold text-fg">{actionText(update)} <Badge tone="warning">Waiting for you</Badge></p>
                      <UpdateTask update={update} />
                      <p className="text-muted">{refusedBecause(update.refusalCode)}</p>
                      <p className="text-xs text-muted">Code {update.operationRef} · sent {formatDateTime(update.reportedAt)}{update.phoneTime ? ` · done ${formatDateTime(update.phoneTime)} by the phone’s clock` : ''}</p>
                    </div>
                    <Button variant="primary" onClick={() => setClosing(update)}>Close this update</Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {data.settled.pagination.total > 0 ? (
              <Card title={`Closed updates (${data.settled.pagination.total})`}>
                <ul className="divide-y divide-line">
                  {data.settled.items.map((update) => <ClosedUpdate key={update.id} update={update} />)}
                </ul>
                <Pagination className="mt-3" pagination={data.settled.pagination} onPageChange={setPage} onLimitChange={(next) => { setLimit(toPageSize(next)); setPage(1); }} />
              </Card>
            ) : null}
          </div>
        )}
      </QueryView>
      <Modal open={closing !== null} onClose={() => setClosing(null)} wide title="Close this update" description={closing ? `${actionText(closing)} · order ${closing.order.orderNumber}` : undefined}>
        {closing ? <SettleBody rider={rider} update={closing} onClose={() => setClosing(null)} onDone={() => { query.reload(); onSettled(); }} /> : null}
      </Modal>
    </section>
  );
}

function UpdateTask({ update }) {
  return (
    <p className="text-fg">
      Order <Link href={`/orders/${update.order.id}`} className="font-mono text-[13px] font-semibold text-primary hover:underline">{update.order.orderNumber}</Link>
      <span className="text-muted"> · {update.order.customerName}{update.returnReference ? ` · return ${update.returnReference}` : ''}{update.receiptNumber ? ` · receipt ${update.receiptNumber}` : ''}</span>
    </p>
  );
}

function ClosedUpdate({ update }) {
  const difference = amountDifference(update.phoneAmountPaise, update.recordedAmountPaise);
  return (
    <li className="space-y-0.5 py-2.5 text-sm">
      <p className="font-semibold text-fg">{actionText(update)} <span className="font-normal text-muted">· {RESOLUTION_LABEL[update.resolution] ?? update.resolution}{update.recordedAmountPaise ? `: ${formatCurrency(update.recordedAmountPaise)}` : ''}</span></p>
      {difference ? <p className="text-warning">{difference}</p> : null}
      {update.paymentReversed ? <p className="text-danger">The linked payment was reversed later, so it no longer counts.</p> : null}
      <UpdateTask update={update} />
      <p className="text-xs text-muted">{update.reason} · {update.settledByName}, {formatDateTime(update.settledAt)} · code {update.operationRef}</p>
    </li>
  );
}

function SettleBody({ rider, update, onClose, onDone }) {
  const matches = useApiQuery(`rider-settlement-matches:${update.id}`, (signal) => fetchSettlementMatches(rider.id, update.id, signal));
  return (
    <QueryView query={matches} skeleton={<TableSkeleton rows={2} columns={2} />}>
      {(data) => <SettleForm rider={rider} update={update} choices={settleChoices(data)} onClose={onClose} onDone={onDone} />}
    </QueryView>
  );
}

function SettleForm({ rider, update, choices, onClose, onDone }) {
  const admin = useAdmin();
  const toast = useToast();
  const canSayNone = admin.role === 'SUPER_ADMIN';
  const [choice, setChoice] = useState('');
  const [reason, setReason] = useState('');
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // One retry key while this dialog is open: a double click or a retry closes the update once.
  const [requestId] = useState(randomId);
  const picked = choices.find((option) => option.value === choice);
  const difference = picked ? amountDifference(update.phoneAmountPaise, picked.row.amountPaise) : null;

  const submit = async (event) => {
    event.preventDefault();
    setPasswordError(null);
    if (!picked && choice !== NONE) return setError('Choose the record that covers this money.');
    if (reason.trim().length < 5) return setError('Say what you found out (at least 5 characters).');
    if (choice === NONE && password === '') return setPasswordError('Enter your password to confirm.');
    setBusy(true);
    setError(null);
    try {
      const body = picked ? picked.body : { resolution: 'NO_MONEY_MOVED', currentPassword: password };
      await settlePhoneUpdate(rider.id, { requestId, reportId: update.id, reason: reason.trim(), ...body });
      toast.success(`Closed. ${rider.name}'s phone will show it as sorted out.`);
      onClose();
      onDone();
    } catch (failure) {
      const problem = toApiError(failure);
      const forPassword = passwordFieldError(problem);
      if (forPassword) setPasswordError(forPassword);
      else setError(getErrorMessage(problem));
      setPassword('');
      setBusy(false);
    }
  };

  const option = (value, label, hint) => (
    <label key={value} className={cn('flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm', choice === value ? 'border-primary bg-primary-soft' : 'border-line hover:bg-bg')}>
      <input type="radio" name="settle-choice" value={value} checked={choice === value} onChange={() => setChoice(value)} className="mt-1 accent-primary" />
      <span className="min-w-0"><span className="font-semibold text-fg">{label}</span><span className="block text-xs text-muted">{hint}</span></span>
    </label>
  );
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {choices.length === 0 ? (
        <p className="flex gap-2 rounded-lg bg-warning-soft px-3 py-2 text-sm text-fg"><Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> <span>No record covers this money yet. {recordFirst(update, rider.name)}</span></p>
      ) : null}
      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium text-fg">Which record covers this money?</legend>
        {choices.map((item) => option(item.value, item.label, `${item.row.recordedByName}, ${formatDateTime(item.row.happenedAt)}${item.row.note ? ` · ${item.row.note}` : ''}`))}
        {canSayNone
          ? option(NONE, 'None: no money moved', `${rider.name} took or paid nothing for this, or the cash is already recorded without their name. Say which in the reason.`)
          : <p className="text-xs text-muted">If no money moved, a super admin has to close this update.</p>}
      </fieldset>
      {difference ? <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-fg">This record is {difference}. Both amounts are kept.</p> : null}
      <TextArea label="What did you find out?" required rows={2} minLength={5} maxLength={300} placeholder="e.g. Counted with the rider at the evening handover" value={reason} onChange={(event) => setReason(event.target.value)} />
      {choice === NONE ? (
        <PasswordField label="Your password" autoComplete="current-password" hint="Needed because no money record backs this." value={password} onChange={(event) => setPassword(event.target.value)} error={passwordError ?? undefined} disabled={busy} />
      ) : null}
      <p className="text-xs text-muted">This is kept permanently with your name. It cannot be edited or deleted.</p>
      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Not now</Button>
        <Button type="submit" variant="primary" loading={busy} disabled={choices.length === 0 && !canSayNone}>Close update</Button>
      </ModalActions>
    </form>
  );
}
