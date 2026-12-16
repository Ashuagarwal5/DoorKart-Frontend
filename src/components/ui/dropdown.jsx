'use client';

import { useId } from 'react';

import { Combobox } from '@/components/ui/combobox';
import { cn } from '@/utils/cn';

/** A labelled searchable dropdown for toolbars, where the label is small or hidden. */
export function Dropdown({ label, value, options, onChange, className, hideLabel = false, placement }) {
  const id = useId();
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <span id={id} className={hideLabel ? 'sr-only' : 'text-xs font-semibold uppercase tracking-[0.06em] text-muted'}>{label}</span>
      <Combobox labelledBy={id} value={value} options={options} onChange={onChange} placement={placement} />
    </div>
  );
}
