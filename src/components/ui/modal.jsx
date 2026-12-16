'use client';

import { useEffect, useId, useRef } from 'react';

import { Icon } from '@/components/ui/icons';
import { cn } from '@/utils/cn';

/**
 * A modal built on the browser's native <dialog>, which brings a focus trap, Escape to
 * close, and correct screen-reader behaviour for free. Its content is only mounted while
 * open, so a form inside always starts fresh.
 */
/** `wide` widens it for forms; `"lg"` and `"xl"` are for side-by-side layouts. */
export function Modal({ open, onClose, title, description, children, wide = false, className }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      // A click on the dimmed backdrop (the dialog element itself) closes it.
      onClick={(event) => {
        if (event.target === ref.current) {
          onClose();
        }
      }}
      className={cn(
        'text-left whitespace-normal mx-auto mb-0 mt-auto w-full max-w-full rounded-t-2xl border border-line bg-surface p-0 text-fg shadow-xl',
        'sm:my-auto sm:w-[calc(100%-2rem)] sm:rounded-2xl',
        wide === 'xl' ? 'sm:max-w-5xl' : wide === 'lg' ? 'sm:max-w-4xl' : wide ? 'sm:max-w-2xl' : 'sm:max-w-md',
        className
      )}>
      {open ? (
        <div className="flex max-h-[90dvh] flex-col sm:max-h-[85dvh]">
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="break-words text-base font-semibold">
                {title}
              </h2>
              {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-fg">
              <Icon name="close" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4 [&_.combo-panel]:max-w-full">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}

/** A dialog's buttons, kept in view at the bottom while a long form scrolls. */
export function ModalActions({ children }) {
  return (
    <div className="sticky -bottom-4 z-10 -mx-5 -mb-4 grid grid-cols-2 gap-2 border-t border-line bg-surface px-5 py-3 sm:flex sm:justify-end">
      {children}
    </div>
  );
}
