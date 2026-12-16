'use client';

import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/ui/icons';
import { cn } from '@/utils/cn';

const DEBOUNCE_MS = 400;

/**
 * A search box that tells the page what was typed only after a short pause, so the server
 * is not asked on every keystroke. It owns its text; the page owns the applied search
 * (in the URL) and only supplies the starting value.
 */
export function SearchInput({
  defaultValue,
  placeholder,
  label,
  onSearch,
  className,
}) {
  const timer = useRef(undefined);
  const input = useRef(null);
  const [hasText, setHasText] = useState(Boolean(defaultValue));

  const clear = () => {
    clearTimeout(timer.current);
    input.current.value = '';
    input.current.focus();
    setHasText(false);
    onSearch('');
  };

  // No pending search should fire after the page is gone.
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className={cn('relative w-full max-w-sm', className)}>
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        ref={input}
        type="text"
        inputMode="search"
        aria-label={label}
        placeholder={placeholder}
        defaultValue={defaultValue}
        onChange={(event) => {
          const value = event.target.value.trim();
          setHasText(event.target.value !== '');
          clearTimeout(timer.current);
          timer.current = setTimeout(() => onSearch(value), DEBOUNCE_MS);
        }}
        className="min-h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-10 text-sm placeholder:text-muted/70"
      />
      {hasText ? (
        <button type="button" onClick={clear} aria-label="Clear search" className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:bg-bg hover:text-fg">
          <Icon name="close" className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
