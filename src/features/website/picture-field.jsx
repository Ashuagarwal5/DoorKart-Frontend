'use client';

import { useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { uploadMedia } from '@/services/api/admin-api';
import { getErrorMessage } from '@/services/api/api-error';
import { resolveMediaUrl } from '@/services/api/config';

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';

/** One uploaded picture: choose, replace or remove. `value` is the address the server gave it, or null. */
export function PictureField({ label, hint, value, onChange, error, disabled }) {
  const input = useRef(null);
  const [isUploading, setIsUploading] = useState(false);
  const [problem, setProblem] = useState(null);

  const upload = async (file) => {
    if (!ACCEPT.split(',').includes(file.type)) {
      setProblem('Choose a picture: JPG, PNG, WebP or GIF.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setProblem('Pictures can be up to 5 MB.');
      return;
    }
    setProblem(null);
    setIsUploading(true);
    try {
      onChange((await uploadMedia(file)).url);
    } catch (failure) {
      setProblem(getErrorMessage(failure));
    } finally {
      setIsUploading(false);
    }
  };

  const message = problem ?? error;
  return (
    <div role="group" aria-label={label} className="space-y-1.5">
      <p className="text-sm font-medium text-fg">{label}</p>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-bg text-muted">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resolveMediaUrl(value)} alt="" className="h-full w-full object-cover" />
          ) : (
            <Icon name="image" />
          )}
        </span>
        <Button size="sm" loading={isUploading} disabled={disabled} onClick={() => input.current?.click()}>
          {isUploading ? 'Uploading…' : value ? 'Change picture' : 'Upload picture'}
        </Button>
        {value ? (
          <Button size="sm" variant="ghost" disabled={disabled || isUploading} onClick={() => onChange(null)}>
            Remove
          </Button>
        ) : null}
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled || isUploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Cleared so choosing the same file again still counts as a change.
            event.target.value = '';
            if (file) upload(file);
          }}
        />
      </div>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      {message ? <p role="alert" className="text-xs font-medium text-danger">{message}</p> : null}
    </div>
  );
}
