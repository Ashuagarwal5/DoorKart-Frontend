'use client';

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { codeDigits, codeState, resendWait } from '@/features/delivery/delivery-check-model';
import { useNow } from '@/hooks/use-now';
import { getErrorMessage } from '@/services/api/api-error';
import { formatDateTime } from '@/utils/date';

const EMAIL_CHECK_MS = 4000;

/**
 * The customer's delivery code at the door: send it, then type the six digits the customer reads out. Used by a rider
 * on My day and by the shop for an order without a rider. The code itself never reaches this screen.
 *
 * `send`, `verify(code)` and `refresh` answer with the new verification, which goes to `onChange`. `onRefused(error)`
 * may take over an error (the delivery moved on) by returning true.
 */
export function CodeCheck({ verification, send, verify, refresh, onChange, onRefused, shopHelp }) {
  const now = useNow();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const state = codeState(verification, now);
  const wait = resendWait(verification, now);
  const emailPending = state === 'SENT' && verification.emailStatus === 'PENDING';

  // The email leaves a moment after the code is made; look again until it is known whether it went.
  useEffect(() => {
    if (!emailPending) return undefined;
    // Only the email note is waiting, so a failed look changes nothing: the next one tries again.
    const timer = window.setInterval(() => { refresh().then(onChange, () => undefined); }, EMAIL_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [emailPending, refresh, onChange]);

  const run = async (kind, work) => {
    setBusy(kind);
    setError(null);
    try {
      onChange(await work());
      if (kind !== 'refresh') setCode('');
    } catch (failure) {
      if (onRefused?.(failure)) return;
      setError(getErrorMessage(failure));
      if (kind === 'verify') {
        setCode('');
        // The tries left, or that the code is over. The message above already says what went wrong.
        refresh().then(onChange, () => undefined);
      }
    } finally {
      setBusy(null);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    if (code.length !== 6) {
      setError('Enter all 6 digits of the code.');
      return;
    }
    run('verify', () => verify(code));
  };

  if (state === null) return null;
  if (state === 'VERIFIED') return <VerifiedNote verification={verification} />;

  const checkAgain = (
    <Button type="button" variant="ghost" loading={busy === 'refresh'} disabled={busy !== null} onClick={() => run('refresh', refresh)} className="-ml-3 gap-1.5">
      <Icon name="refresh" className="h-4 w-4" /> Check again
    </Button>
  );

  return (
    <div className="space-y-3 text-sm">
      {!verification.canSend ? (
        <p className="rounded-xl bg-warning-soft px-3 py-2 text-fg">This order was placed without a DoorKart account, so no code can be sent. {shopHelp}</p>
      ) : state === 'SENT' ? (
        <form onSubmit={submit} className="space-y-3">
          <p className="text-fg">Ask the customer for the 6-digit code. They see it in the DoorKart app, on the website and in their email.</p>
          <TextField
            label="Delivery code"
            inputMode="numeric"
            autoComplete="off"
            placeholder="6 digits"
            value={code}
            disabled={busy !== null}
            onChange={(event) => setCode(codeDigits(event.target.value))}
            hint={`Works until ${formatDateTime(verification.expiresAt)}.${verification.triesLeft !== null && verification.triesLeft < 5 ? ` Tries left: ${verification.triesLeft}.` : ''}`}
          />
          {verification.emailStatus === 'FAILED' ? <p className="text-xs text-warning">The email could not be sent. The customer can still see the code in the app and on the website.</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" loading={busy === 'verify'} disabled={busy !== null} className="min-h-11">Check code</Button>
            <Button type="button" loading={busy === 'send'} disabled={busy !== null || wait > 0} onClick={() => run('send', send)} className="min-h-11">
              {wait > 0 ? `Send again in ${wait} s` : 'Send again'}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p className="text-fg">
            {state === 'LOCKED'
              ? 'Too many wrong codes were entered. Send a new code and ask the customer again.'
              : state === 'EXPIRED'
                ? 'The last code no longer works. Send a new one.'
                : 'When the goods are with the customer, send them the delivery code and ask them to read it out.'}
          </p>
          <Button type="button" variant="primary" loading={busy === 'send'} disabled={busy !== null} onClick={() => run('send', send)} className="min-h-11 gap-1.5">
            <Icon name="send" className="h-4 w-4" /> {state === 'NOT_SENT' ? 'Send code' : 'Send a new code'}
          </Button>
        </>
      )}
      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">{error}</p> : null}
      <div className="border-t border-line pt-2 text-xs text-muted">
        <p>{verification.canSend ? <>No code or no internet? {shopHelp}</> : null} Once it is confirmed, check again here.</p>
        {checkAgain}
      </div>
    </div>
  );
}

export function VerifiedNote({ verification }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-success-soft px-3 py-2 text-sm font-semibold text-success">
      <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0" />
      {verification.verifiedBy === 'SHOP_ASSISTED' ? 'The shop confirmed this delivery with the customer by phone.' : 'The customer’s code is right.'}
    </p>
  );
}
