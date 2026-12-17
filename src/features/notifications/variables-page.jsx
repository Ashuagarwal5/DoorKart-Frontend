'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import { StatCard } from '@/components/ui/stat-card';
import { DetailSkeleton, EmptyState, QueryView } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchNotificationEvents, fetchNotificationVariables } from '@/services/api/notifications-api';
import { copyText } from '@/utils/clipboard';
import { cn } from '@/utils/cn';

import { GroupIcon } from './event-picker';
import { FilterChips } from './filter-chips';
import { NotificationsNav } from './notifications-nav';

/** Variable groups, in the order a message usually reads: who, what order, where to, what product, then the shop. */
const VARIABLE_GROUP_STYLE = {
  customer: { icon: 'customers', className: 'bg-info-soft text-info' },
  order: { icon: 'orders', className: 'bg-primary-soft text-primary' },
  delivery: { icon: 'location', className: 'bg-info-soft text-info' },
  product: { icon: 'products', className: 'bg-success-soft text-success' },
  return: { icon: 'returns', className: 'bg-warning-soft text-warning' },
  review: { icon: 'star', className: 'bg-danger-soft text-danger' },
  store: { icon: 'settings', className: 'bg-bg text-muted' },
};
/** The API names groups in lower case ("order"); the page shows them capitalised. */
const groupStyle = (group) => VARIABLE_GROUP_STYLE[String(group).toLowerCase()] ?? { icon: 'braces', className: 'bg-bg text-muted' };
const groupName = (group) => String(group).charAt(0).toUpperCase() + String(group).slice(1);
const ORDER = Object.keys(VARIABLE_GROUP_STYLE);
const rank = (group) => (ORDER.includes(String(group).toLowerCase()) ? ORDER.indexOf(String(group).toLowerCase()) : ORDER.length);
const sortGroups = (groups) => [...groups].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

const loadCatalog = async () => {
  const [variables, events] = await Promise.all([fetchNotificationVariables(), fetchNotificationEvents()]);
  return { variables, events };
};

/**
 * Every placeholder a template can use, grouped, with what it means, an example, and which
 * events offer it; and below, which events can use which group.
 */
export function VariablesPage() {
  const query = useApiQuery('notification-catalog', loadCatalog);
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [eventKey, setEventKey] = useState('');
  const [group, setGroup] = useState('');
  const [inboxOnly, setInboxOnly] = useState(false);

  const copy = async (key) => {
    try {
      await copyText(`{${key}}`);
      toast.success(`Copied {${key}}`);
    } catch {
      toast.error('Could not copy. Select the text and copy it instead.');
    }
  };

  return (
    <>
      <PageHeader title="Variables" description="Placeholders a template can use. Each one is replaced with the customer’s real details when the message is sent." />
      <NotificationsNav />
      <QueryView query={query} skeleton={<DetailSkeleton />}>
        {({ variables, events }) => {
          const usedBy = (key) => events.filter((event) => event.variables.includes(key));
          const groups = sortGroups(new Set(variables.map((variable) => variable.group)));
          const chosenEvent = events.find((event) => event.key === eventKey);
          const term = search.trim().toLowerCase();
          const shown = variables.filter(
            (variable) =>
              (!chosenEvent || chosenEvent.variables.includes(variable.key)) &&
              (!group || variable.group === group) &&
              (!inboxOnly || variable.sensitive) &&
              (!term || `${variable.key} ${variable.label} ${variable.description}`.toLowerCase().includes(term))
          );
          const chips = [
            term && { label: `Search: ${search.trim()}`, clear: () => { setSearch(''); setSearchResetKey((value) => value + 1); } },
            chosenEvent && { label: `Usable in: ${chosenEvent.name}`, clear: () => setEventKey('') },
            group && { label: `Group: ${groupName(group)}`, clear: () => setGroup('') },
            inboxOnly && { label: 'Inbox only', clear: () => setInboxOnly(false) },
          ].filter(Boolean);
          const clearAll = () => {
            setSearch('');
            setSearchResetKey((value) => value + 1);
            setEventKey('');
            setGroup('');
            setInboxOnly(false);
          };

          return (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard label="Variables" icon="braces" value={variables.length} active={chips.length === 0} onClick={clearAll} />
                <StatCard label="Groups" icon="grid" tone="success" value={groups.length} active={Boolean(group)} onClick={() => setGroup('')} />
                <StatCard label="Inbox only" icon="eyeOff" tone="warning" value={variables.filter((variable) => variable.sensitive).length} active={inboxOnly} onClick={() => setInboxOnly(!inboxOnly)} />
                <StatCard label="Events" icon="event" tone="neutral" value={events.length} onClick={() => document.getElementById('matrix-heading')?.scrollIntoView({ behavior: 'smooth' })} />
              </div>

              <div className="rounded-2xl border border-line bg-surface p-3 shadow-sm">
                <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2">
                    <span aria-hidden="true" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted">Search</span>
                    <SearchInput key={searchResetKey} label="Search variables" placeholder="Name, placeholder or meaning" defaultValue={search} onSearch={setSearch} className="!max-w-none" />
                  </div>
                  <Dropdown label="Usable in event" value={eventKey} onChange={setEventKey}
                    options={[{ value: '', label: 'Any event' }, ...events.map((event) => ({ value: event.key, label: `${event.group} · ${event.name}` }))]} />
                  <Dropdown label="Group" value={group} onChange={setGroup}
                    options={[{ value: '', label: 'All groups' }, ...groups.map((value) => ({ value, label: groupName(value) }))]} />
                </div>
                <FilterChips chips={chips} onClearAll={clearAll} />
              </div>

              {shown.length === 0 ? (
                <EmptyState icon="braces" title="No variables match" message="Try a different search, event or group." action={<Button onClick={clearAll}>Clear filters</Button>} />
              ) : (
                <div className="gap-4 xl:columns-2">
                  {groups.filter((name) => shown.some((variable) => variable.group === name)).map((name) => {
                    const style = groupStyle(name);
                    const inGroup = shown.filter((variable) => variable.group === name);
                    return (
                      <section key={name} aria-labelledby={`group-${name}`} className="mb-4 break-inside-avoid overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
                        <header className="flex items-center gap-3 border-b border-line bg-tint px-4 py-2.5">
                          <span aria-hidden="true" className={cn('flex h-8 w-8 items-center justify-center rounded-lg', style.className)}>
                            <Icon name={style.icon} className="h-4 w-4" />
                          </span>
                          <h2 id={`group-${name}`} className="text-[15px] font-bold text-fg">{groupName(name)}</h2>
                          <span className="ml-auto text-xs text-muted">{inGroup.length} {inGroup.length === 1 ? 'variable' : 'variables'}</span>
                        </header>
                        <ul className="divide-y divide-line">
                          {inGroup.map((variable) => {
                            const users = usedBy(variable.key);
                            return (
                              <li key={variable.key} className="flex gap-3 px-4 py-3">
                                <div className="min-w-0 flex-1 space-y-1">
                                  <p className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-fg">{variable.label}</span>
                                    {variable.sensitive ? (
                                      <Badge tone="warning">Inbox only</Badge>
                                    ) : null}
                                  </p>
                                  <p className="text-sm text-muted">{variable.description}</p>
                                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                                    <span className="text-muted">Example <span className="rounded bg-bg px-1.5 py-0.5 font-medium text-fg ring-1 ring-line">{variable.sample || '—'}</span></span>
                                    <span className="text-muted" title={users.map((event) => event.name).join(', ')}>
                                      {users.length === events.length ? 'Every event' : `${users.length} of ${events.length} events`}
                                    </span>
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-start">
                                  <Tooltip label="Copy placeholder">
                                    <button
                                      type="button"
                                      onClick={() => copy(variable.key)}
                                      aria-label={`Copy {${variable.key}}`}
                                      className="inline-flex items-center gap-1.5 rounded-md border border-line bg-bg px-2 py-1 font-mono text-xs text-fg hover:border-primary hover:text-primary">
                                      {`{${variable.key}}`}
                                      <Icon name="copy" className="h-3.5 w-3.5" />
                                    </button>
                                  </Tooltip>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              )}

              <Matrix events={events} variables={variables} groups={groups} onPickEvent={(key) => { setEventKey(key); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
            </div>
          );
        }}
      </QueryView>
    </>
  );
}

/** Which events can use which variable groups, as a grid of ticks. */
function Matrix({ events, variables, groups, onPickEvent }) {
  const groupOf = Object.fromEntries(variables.map((variable) => [variable.key, variable.group]));
  const eventGroups = [...new Set(events.map((event) => event.group))];
  return (
    <section aria-labelledby="matrix-heading" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
      <header className="border-b border-line bg-tint px-4 py-2.5">
        <h2 id="matrix-heading" className="text-[15px] font-bold text-fg">Which events can use which variables</h2>
        <p className="text-xs text-muted">A tick means every variable in that group can be used in the event’s message. Press an event to list just its variables.</p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Variable groups available to each event</caption>
          <thead className="border-b border-line text-xs uppercase tracking-wider text-muted">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-left font-semibold">Event</th>
              {groups.map((name) => (
                <th key={name} scope="col" className="px-3 py-2.5 text-center font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name={groupStyle(name).icon} className="h-3.5 w-3.5" />
                    {groupName(name)}
                  </span>
                </th>
              ))}
              <th scope="col" className="px-4 py-2.5 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {eventGroups.map((eventGroup) => (
              <MatrixGroup key={eventGroup} name={eventGroup} events={events.filter((event) => event.group === eventGroup)} groups={groups} groupOf={groupOf} onPickEvent={onPickEvent} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MatrixGroup({ name, events, groups, groupOf, onPickEvent }) {
  return (
    <>
      <tr className="bg-bg/60">
        <th scope="rowgroup" colSpan={groups.length + 2} className="px-4 py-1.5 text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
          <span className="inline-flex items-center gap-2">
            <GroupIcon group={name} className="h-5 w-5 rounded-md [&_svg]:h-3 [&_svg]:w-3" />
            {name}
          </span>
        </th>
      </tr>
      {events.map((event) => {
        const has = new Set(event.variables.map((key) => groupOf[key]));
        return (
          <tr key={event.key} className="border-t border-line hover:bg-primary-soft/20">
            <th scope="row" className="px-4 py-2 text-left font-normal">
              <button type="button" onClick={() => onPickEvent(event.key)} className="text-left hover:text-primary hover:underline">
                <span className="font-medium text-fg">{event.name}</span>
                <span className="ml-2 hidden font-mono text-[11px] text-muted sm:inline">{event.key}</span>
              </button>
            </th>
            {groups.map((group) => (
              <td key={group} className="px-3 py-2 text-center">
                {has.has(group) ? (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-success-soft text-success" aria-label="Yes">
                    <Icon name="check" className="h-3.5 w-3.5" />
                  </span>
                ) : (
                  <span className="text-line" aria-label="No">—</span>
                )}
              </td>
            ))}
            <td className="px-4 py-2 text-right tabular-nums text-muted">{event.variables.length}</td>
          </tr>
        );
      })}
    </>
  );
}
