'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/utils/cn';

/** Each event group's icon and colour, shared by the picker and the catalog pages. */
export const GROUP_STYLE = {
  Orders: { icon: 'orders', className: 'bg-primary-soft text-primary' },
  Payments: { icon: 'rupee', className: 'bg-success-soft text-success' },
  Returns: { icon: 'returns', className: 'bg-warning-soft text-warning' },
  Account: { icon: 'customers', className: 'bg-info-soft text-info' },
  Reviews: { icon: 'star', className: 'bg-danger-soft text-danger' },
  Products: { icon: 'inventory', className: 'bg-primary-soft text-primary' },
};
const styleFor = (group) => GROUP_STYLE[group] ?? { icon: 'event', className: 'bg-bg text-muted' };

export function GroupIcon({ group, className }) {
  const style = styleFor(group);
  return (
    <span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center rounded-xl', style.className, className ?? 'h-10 w-10')}>
      <Icon name={style.icon} className="h-[18px] w-[18px]" />
    </span>
  );
}

/** Whether an event already sends something, from this template's point of view. */
function templateState(event, currentTemplateId) {
  const others = event.templates.filter((template) => template.id !== currentTemplateId);
  const enabled = others.find((template) => template.isEnabled);
  if (enabled) return { tone: 'success', text: `Uses “${enabled.name}”` };
  if (others.length > 0) return { tone: 'warning', text: `${others.length} draft${others.length === 1 ? '' : 's'}` };
  return { tone: 'neutral', text: 'No template yet' };
}

/**
 * The event a template answers, shown as a card with its meaning, and changed in a grouped,
 * searchable gallery instead of a long plain list.
 */
export function EventPicker({ events, value, onChange, currentTemplateId, labelId }) {
  const [open, setOpen] = useState(false);
  const selected = events.find((event) => event.key === value);
  const state = selected ? templateState(selected, currentTemplateId) : null;

  return (
    <div>
      <span id={labelId} className="mb-1.5 block text-sm font-medium text-fg">Business event</span>
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:flex-row sm:items-center">
        {selected ? <GroupIcon group={selected.group} /> : null}
        <div className="min-w-0 flex-1">
          {selected ? (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">{selected.group}</p>
              <p className="flex flex-wrap items-center gap-x-2 font-semibold text-fg">
                {selected.name}
                <span className="font-mono text-[11px] font-normal text-muted">{selected.key}</span>
              </p>
              <p className="text-sm text-muted">{selected.description}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge tone={state.tone}>{state.text}</Badge>
                {!selected.isEnabled ? <Badge tone="danger">Event turned off</Badge> : null}
                <Badge>{selected.variables.length} variables</Badge>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">Choose the event that sends this message.</p>
          )}
        </div>
        <Button aria-describedby={labelId} onClick={() => setOpen(true)} className="shrink-0">
          <Icon name="event" className="h-4 w-4" /> {selected ? 'Change event' : 'Choose event'}
        </Button>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} wide="lg" title="Choose the event" description="The message is sent to the customer each time this happens.">
        <EventGallery
          events={events}
          value={value}
          currentTemplateId={currentTemplateId}
          onPick={(key) => {
            setOpen(false);
            if (key !== value) onChange(key);
          }}
        />
      </Modal>
    </div>
  );
}

function EventGallery({ events, value, currentTemplateId, onPick }) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const shown = events.filter((event) => !needle || `${event.name} ${event.key} ${event.description} ${event.group}`.toLowerCase().includes(needle));
  const groups = [...new Set(shown.map((event) => event.group))];

  return (
    <div className="space-y-4">
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          type="search"
          autoFocus
          aria-label="Search events"
          placeholder="Search by name, identifier or meaning"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm placeholder:text-muted/70"
        />
      </div>
      {groups.length === 0 ? <p className="py-6 text-center text-sm text-muted">No event matches “{query.trim()}”.</p> : null}
      {groups.map((group) => (
        <section key={group} aria-label={group}>
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-muted">
            <GroupIcon group={group} className="h-6 w-6 rounded-md [&_svg]:h-3.5 [&_svg]:w-3.5" />
            {group}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {shown.filter((event) => event.group === group).map((event) => {
              const state = templateState(event, currentTemplateId);
              const isCurrent = event.key === value;
              return (
                <button
                  key={event.key}
                  type="button"
                  aria-pressed={isCurrent}
                  onClick={() => onPick(event.key)}
                  className={cn(
                    'flex flex-col gap-1 rounded-xl border p-3 text-left transition hover:border-primary hover:shadow-sm',
                    isCurrent ? 'border-primary bg-primary-soft/40 ring-1 ring-primary' : 'border-line bg-surface'
                  )}>
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-fg">{event.name}</span>
                    {isCurrent ? <Icon name="check" className="h-4 w-4 text-primary" /> : null}
                  </span>
                  <span className="line-clamp-2 text-xs text-muted">{event.description}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    <Badge tone={state.tone}>{state.text}</Badge>
                    {!event.isEnabled ? <Badge tone="danger">Off</Badge> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
