'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { PasswordField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { ApiError, getErrorMessage, toApiError } from '@/services/api/api-error';
import { cn } from '@/utils/cn';

/** The answer to a wrong or missing password, shown under the field rather than as a general error. */
export function passwordFieldError(failure) {
  if (failure instanceof ApiError && failure.code === 'INVALID_CREDENTIALS') return 'Your password is not correct.';
  if (failure instanceof ApiError && failure.code === 'REAUTH_REQUIRED') return 'Enter your password to confirm.';
  return null;
}

/**
 * "Are you sure?" for powerful staff changes, confirmed with the signed-in super admin's own password.
 * The server checks the password (and limits wrong ones); this only collects it. The body is mounted
 * only while open, so the password never lingers in memory after the dialog closes.
 */
export function PasswordConfirmDialog(props) {
  return (
    <Modal open={props.open} onClose={props.onClose} title={props.title}>
      <ConfirmBody {...props} />
    </Modal>
  );
}

function ConfirmBody({ children, confirmLabel, tone = 'primary', onConfirm, onClose }) {
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [isBusy, setIsBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    if (password === '') {
      setFieldError('Enter your password to confirm.');
      return;
    }
    setIsBusy(true);
    setFieldError(null);
    setFormError(null);
    try {
      await onConfirm(password);
      onClose();
    } catch (error) {
      const failure = toApiError(error);
      const forField = passwordFieldError(failure);
      if (forField) setFieldError(forField);
      else setFormError(getErrorMessage(failure));
      setPassword('');
      setIsBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="flex gap-3">
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-primary')}>
          <Icon name={tone === 'danger' ? 'alert' : 'lock'} />
        </span>
        <div className="min-w-0 space-y-2 break-words text-sm leading-relaxed text-fg">{children}</div>
      </div>
      <PasswordField
        label="Your password"
        autoComplete="current-password"
        hint="Needed for changes to staff access."
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldError ?? undefined}
        disabled={isBusy}
        autoFocus
      />
      {formError ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{formError}</p> : null}
      <ModalActions>
        <Button onClick={onClose} disabled={isBusy}>Not now</Button>
        <Button type="submit" variant={tone === 'danger' ? 'danger' : 'primary'} loading={isBusy}>{confirmLabel}</Button>
      </ModalActions>
    </form>
  );
}
