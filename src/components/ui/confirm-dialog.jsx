'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { TextArea } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { getErrorMessage } from '@/services/api/api-error';
import { cn } from '@/utils/cn';

/** "Are you sure?" for actions that matter. The buttons lock while the request is running. */
export function ConfirmDialog(props) {
  // The body is only mounted while open, so its state (note, error) resets every time.
  return (
    <Modal open={props.open} onClose={props.onClose} title={props.title}>
      <ConfirmBody {...props} />
    </Modal>
  );
}

function ConfirmBody({
  children, confirmLabel, tone = 'primary', noteLabel, minNoteLength = 0, onConfirm, onClose,
}) {
  const [note, setNote] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState(null);

  const confirm = async () => {
    setIsBusy(true);
    setError(null);
    try {
      await onConfirm(note.trim());
      onClose();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-primary')}>
          <Icon name={tone === 'danger' ? 'alert' : 'info'} />
        </span>
        <div className="min-w-0 space-y-2 break-words text-sm leading-relaxed text-fg">{children}</div>
      </div>
      {noteLabel ? (
        <TextArea
          label={noteLabel}
          rows={2}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          disabled={isBusy}
        />
      ) : null}
      {error ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <ModalActions>
        <Button onClick={onClose} disabled={isBusy}>
          Not now
        </Button>
        <Button
          variant={tone === 'danger' ? 'danger' : 'primary'}
          loading={isBusy}
          disabled={note.trim().length < minNoteLength}
          onClick={confirm}>
          {confirmLabel}
        </Button>
      </ModalActions>
    </div>
  );
}
