'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button, buttonClass } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import { StatCard } from '@/components/ui/stat-card';
import { DetailSkeleton, EmptyState, QueryView } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useApiQuery } from '@/hooks/use-api-query';
import { useUrlParams } from '@/hooks/use-url-params';
import { getErrorMessage } from '@/services/api/api-error';
import { fetchNotificationEvents, setEventEnabled } from '@/services/api/notifications-api';
import { cn } from '@/utils/cn';

import { FilterChips } from './filter-chips';
import { NotificationsNav } from './notifications-nav';

const FILTER_OPTIONS = [
  { value: '', label: 'All events' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
  { value: 'silent', label: 'On, but sends nothing' },
];
const hasTemplate = (event) => event.templates.some((template) => template.isEnabled);
const TESTS = {
  on: (event) => event.isEnabled,
  off: (event) => !event.isEnabled,
  silent: (event) => event.isEnabled && !hasTemplate(event),
};

export function EventsPage() {
  const url = useUrlParams();
  const query = useApiQuery('notification-events', fetchNotificationEvents);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [search, setSearch] = useState('');
  const filter = TESTS[url.get('filter')] ? url.get('filter') : '';

  const all = query.status === 'success' ? query.data : [];
  const count = (test) => (query.status === 'success' ? all.filter(test).length : undefined);
  const term = search.trim().toLowerCase();
  const chips = [
    term && { label: `Search: ${search.trim()}`, clear: () => { setSearch(''); setSearchResetKey((key) => key + 1); } },
    filter && { label: FILTER_OPTIONS.find((option) => option.value === filter).label, clear: () => url.set({ filter: '' }) },
  ].filter(Boolean);
  const clearAll = () => {
    setSearch('');
    setSearchResetKey((key) => key + 1);
    url.set({ filter: '' });
  };
  const matches = (event) =>
    (!filter || TESTS[filter](event)) &&
    (!term || `${event.name} ${event.key} ${event.description} ${event.group}`.toLowerCase().includes(term));

  return (
    <>
      <PageHeader title="Events" description="Business events that can notify a customer. Turning an event off stops every notification for it." />
      <NotificationsNav />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="All events" icon="event" value={count(() => true)} loading={query.status === 'loading'} active={!filter} onClick={() => url.set({ filter: '' })} />
        <StatCard label="On" icon="check" tone="success" value={count(TESTS.on)} loading={query.status === 'loading'} active={filter === 'on'} onClick={() => url.set({ filter: 'on' })} />
        <StatCard label="Off" icon="power" tone="neutral" value={count(TESTS.off)} loading={query.status === 'loading'} active={filter === 'off'} onClick={() => url.set({ filter: 'off' })} />
        <StatCard label="Sends nothing" icon="alert" tone="warning" value={count(TESTS.silent)} loading={query.status === 'loading'} active={filter === 'silent'} onClick={() => url.set({ filter: 'silent' })} />
      </div>

      <div className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <span aria-hidden="true" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted">Search</span>
            <SearchInput key={searchResetKey} label="Search events" placeholder="Event name, identifier or description" defaultValue={search} onSearch={setSearch} className="!max-w-none" />
          </div>
          <Dropdown label="Status" value={filter} options={FILTER_OPTIONS} onChange={(value) => url.set({ filter: value })} />
        </div>
        <FilterChips chips={chips} onClearAll={clearAll} />
      </div>

      {count(TESTS.silent) > 0 ? (
        <div role="status" className="mb-4 flex flex-col gap-3 rounded-2xl border border-warning/40 bg-warning-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-fg">
            <Icon name="alert" className="mt-0.5 h-4 w-4 text-warning" />
            <span>
              <strong>{count(TESTS.silent)} of {count(TESTS.on)}</strong> events that are on have no enabled template, so customers get no notification for them. Give each one a template to start sending.
            </span>
          </p>
          <div className="flex shrink-0 gap-2">
            {filter !== 'silent' ? <Button size="sm" onClick={() => url.set({ filter: 'silent' })}>Show them</Button> : null}
            <Link href="/notifications/templates/new" className={buttonClass({ size: 'sm', variant: 'primary' })}>
              <Icon name="plus" className="h-3.5 w-3.5" /> Create template
            </Link>
          </div>
        </div>
      ) : null}

      <QueryView query={query} skeleton={<DetailSkeleton />}>
        {(events) => {
          const shown = events.filter(matches);
          if (shown.length === 0) {
            return <EmptyState icon="event" title="No events match" message="Try a different search or status." action={<Button onClick={clearAll}>Clear filters</Button>} />;
          }
          const groups = [...new Set(shown.map((event) => event.group))];
          return (
            <div className="space-y-4">
              {groups.map((group) => {
                const inGroup = shown.filter((event) => event.group === group);
                return (
                  <section key={group} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
                    <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line bg-tint px-4 py-2.5">
                      <h2 className="text-[15px] font-bold text-fg">{group}</h2>
                      <GroupProgress events={inGroup} />
                    </header>
                    <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_15rem_auto] gap-x-4 border-b border-line px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted md:grid">
                      <span>Event</span>
                      <span>Message template</span>
                      <span className="w-[5.5rem] text-right">Sending</span>
                    </div>
                    <ul className="divide-y divide-line">
                      {inGroup.map((event) => <EventRow key={event.key} event={event} onChanged={query.reload} />)}
                    </ul>
                  </section>
                );
              })}
            </div>
          );
        }}
      </QueryView>
    </>
  );
}

/** How many of a group's events actually send something, as a short bar and a count. */
function GroupProgress({ events }) {
  const on = events.filter(TESTS.on);
  const ready = on.filter(hasTemplate).length;
  const share = on.length === 0 ? 0 : Math.round((ready / on.length) * 100);
  return (
    <span className="flex items-center gap-2 text-xs text-muted">
      <span aria-hidden="true" className="h-1.5 w-20 overflow-hidden rounded-full bg-line">
        <span className={cn('block h-full rounded-full', share === 100 ? 'bg-success' : 'bg-warning')} style={{ width: `${share}%` }} />
      </span>
      {ready} of {on.length} on {on.length === 1 ? 'has' : 'have'} a template
      {events.length > on.length ? ` · ${events.length - on.length} off` : ''}
    </span>
  );
}

function EventRow({ event, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [showVariables, setShowVariables] = useState(false);
  const active = event.templates.find((template) => template.isEnabled);

  async function toggle() {
    setBusy(true);
    try {
      await setEventEnabled(event.key, !event.isEnabled);
      toast.success(event.isEnabled ? `${event.name} turned off.` : `${event.name} turned on.`);
      onChanged();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={cn('px-4 py-3', !event.isEnabled && 'bg-bg/50')}>
      <div className="grid gap-x-4 gap-y-2 md:grid-cols-[minmax(0,1fr)_15rem_auto] md:items-center">
        <div className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-semibold text-fg">{event.name}</span>
            <span className="font-mono text-[11px] text-muted">{event.key}</span>
          </p>
          <p className="text-sm text-muted md:truncate" title={event.description}>{event.description}</p>
        </div>

        <div className="min-w-0 text-sm">
          {!event.isEnabled ? (
            <span className="text-muted">Off, nothing is sent</span>
          ) : active ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <Icon name="template" className="h-4 w-4 text-success" />
              <Link className="truncate font-medium text-primary hover:underline" href={`/notifications/templates/${active.id}`} title={active.name}>{active.name}</Link>
            </span>
          ) : event.templates.length > 0 ? (
            <span className="flex flex-wrap items-center gap-x-2">
              <span className="text-warning">{event.templates.length} {event.templates.length === 1 ? 'template' : 'templates'}, none on</span>
              <Link className="text-xs font-semibold text-primary hover:underline" href={`/notifications/templates?eventKey=${encodeURIComponent(event.key)}`}>Turn one on</Link>
            </span>
          ) : (
            <Link href={`/notifications/templates/new?event=${encodeURIComponent(event.key)}`} className={buttonClass({ size: 'sm' })}>
              <Icon name="plus" className="h-3.5 w-3.5" /> Create template
            </Link>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 md:justify-end">
          <button type="button" aria-expanded={showVariables} onClick={() => setShowVariables(!showVariables)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-fg md:hidden">
            Variables ({event.variables.length})
            <Icon name="chevronDown" className={cn('h-3.5 w-3.5 transition-transform', showVariables && 'rotate-180')} />
          </button>
          <Switch label={<>{event.isEnabled ? 'On' : 'Off'}<span className="sr-only">: {event.name}</span></>} checked={event.isEnabled} disabled={busy} onChange={toggle} />
        </div>
      </div>

      <button type="button" aria-expanded={showVariables} onClick={() => setShowVariables(!showVariables)}
        className="mt-1 hidden items-center gap-1 text-xs font-semibold text-muted hover:text-fg md:inline-flex">
        {showVariables ? 'Hide' : 'Show'} the {event.variables.length} variables a template can use
        <Icon name="chevronDown" className={cn('h-3.5 w-3.5 transition-transform', showVariables && 'rotate-180')} />
      </button>
      {showVariables ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {event.variables.map((variable) => (
            <code key={variable} className="rounded bg-bg px-1.5 py-0.5 text-[11px] text-muted ring-1 ring-line">{`{${variable}}`}</code>
          ))}
        </div>
      ) : null}
    </li>
  );
}
