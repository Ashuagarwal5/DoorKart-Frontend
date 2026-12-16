'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { Icon } from '@/components/ui/icons';
import { cn } from '@/utils/cn';

/**
 * The panel's one dropdown: a button that opens a list with a search box. Arrow keys move, Enter
 * picks, Escape closes, and typing on the closed button opens it already searching.
 *
 * `options` is `[{ value, label }]` with string labels; `onChange` receives the picked value.
 */
export function Combobox({ id, name, value, options, onChange, disabled, required, invalid, describedBy, labelledBy, placement = 'bottom' }) {
  const own = useId();
  const buttonId = id ?? `${own}-button`;
  const listId = `${own}-list`;
  const valueId = `${own}-value`;
  const root = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const search = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const current = String(value ?? '');
  const selected = options.find((option) => option.value === current) ?? options[0];
  const matches = options.filter((option) => option.label.toLowerCase().includes(query.trim().toLowerCase()));

  const openList = (text = '') => {
    setQuery(text);
    setActive(text ? 0 : Math.max(0, options.findIndex((option) => option.value === current)));
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };

  const pick = (option) => {
    close();
    if (option.value !== current) onChange(option.value);
  };

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  // The list hangs off its button. Once the button scrolls out of sight (or under the top bar),
  // the list would float over unrelated parts of the page, so it closes.
  useEffect(() => {
    if (!open) return undefined;
    const followButton = (event) => {
      if (panel.current?.contains(event.target)) return;
      const box = trigger.current.getBoundingClientRect();
      const onTop = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (!root.current.contains(onTop)) setOpen(false);
    };
    window.addEventListener('scroll', followButton, true);
    return () => window.removeEventListener('scroll', followButton, true);
  }, [open]);

  // Before it is painted: keep the list on screen, and in view inside a scrolling dialog.
  useLayoutEffect(() => {
    if (!open) return;
    const box = panel.current;
    box.style.left = '0px';
    const overflow = box.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
    if (overflow > 0) box.style.left = `${-overflow}px`;
    search.current.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest' });
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, listId]);

  const onButtonKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openList();
    } else if (event.key.length === 1 && /\S/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      openList(event.key);
    }
  };

  const onSearchKeyDown = (event) => {
    if (event.key === 'Escape') {
      // Close only the list, not the dialog it may sit in.
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      if (matches.length) setActive((index) => (index + step + matches.length) % matches.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (matches[active]) pick(matches[active]);
    } else if (event.key === 'Tab') {
      close();
    }
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        id={buttonId}
        name={name}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelledBy ? `${labelledBy} ${valueId}` : undefined}
        aria-describedby={labelledBy ? describedBy : [valueId, describedBy].filter(Boolean).join(' ')}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onButtonKeyDown}
        className={cn(
          'flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border bg-surface px-3 text-left text-sm text-fg transition-colors hover:border-muted/50 disabled:bg-bg disabled:text-muted',
          invalid ? 'border-danger' : open ? 'border-primary' : 'border-line'
        )}>
        <span id={valueId} className="truncate">{selected?.label}</span>
        <Icon name="chevronDown" className={cn('h-4 w-4 shrink-0 text-muted', open && 'rotate-180 text-primary')} />
      </button>
      {/* Lets the browser's own "please fill in this field" check keep working. */}
      {required ? <input tabIndex={-1} aria-hidden="true" required value={current} onChange={() => {}} onFocus={() => trigger.current?.focus()} className="pointer-events-none absolute bottom-0 left-4 h-px w-px opacity-0" /> : null}
      {open ? (
        <div ref={panel} className={cn('combo-panel absolute z-40 w-max min-w-full max-w-[min(24rem,90vw)] rounded-xl border border-line bg-surface p-1.5 shadow-xl', placement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5')}>
          <div className="relative mb-1.5">
            <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              ref={search}
              type="text"
              role="combobox"
              aria-label="Search options"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={matches[active] ? `${listId}-${active}` : undefined}
              autoComplete="off"
              placeholder="Search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onSearchKeyDown}
              className="min-h-9 w-full rounded-lg border border-line bg-surface pl-8 pr-2 text-sm text-fg"
            />
          </div>
          <ul id={listId} role="listbox" style={{ scrollbarWidth: 'thin' }} className="max-h-72 overflow-y-auto overscroll-contain">
            {matches.map((option, index) => (
              <li
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option.value === current}
                onPointerEnter={() => setActive(index)}
                onClick={() => pick(option)}
                className={cn('flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm', index === active && 'bg-bg', option.value === current ? 'font-semibold text-primary' : 'text-fg')}>
                <span className="min-w-0 break-words">{option.label}</span>
                {option.value === current ? <Icon name="check" className="h-4 w-4 shrink-0" /> : null}
              </li>
            ))}
          </ul>
          {matches.length === 0 ? <p role="status" className="px-3 py-2 text-sm text-muted">No matches</p> : null}
        </div>
      ) : null}
    </div>
  );
}
