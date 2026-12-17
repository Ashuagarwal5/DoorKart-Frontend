'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button, buttonClass } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
import { Dropdown } from '@/components/ui/dropdown';
import { TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination, toPageSize } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { StatCard } from '@/components/ui/stat-card';
import { Switch } from '@/components/ui/switch';
import { EmptyState, QueryView, TableSkeleton } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { useAdmin } from '@/features/auth/auth-context';
import { useApiQuery } from '@/hooks/use-api-query';
import { useUrlParams } from '@/hooks/use-url-params';
import { getErrorMessage } from '@/services/api/api-error';
import {
  deleteTemplate,
  duplicateTemplate,
  fetchNotificationEvents,
  fetchNotificationOverview,
  fetchTemplates,
  sendTestNotification,
  setTemplateEnabled,
} from '@/services/api/notifications-api';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';

import { FilterChips } from './filter-chips';
import { NotificationsNav } from './notifications-nav';

const ENABLED_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'true', label: 'Enabled' },
  { value: 'false', label: 'Disabled' },
];
const ACTION = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface transition-colors disabled:opacity-50';
const oneOf = (value, allowed) => (allowed.includes(value) ? value : undefined);

export function TemplatesPage() {
  const toast = useToast();
  const admin = useAdmin();
  const url = useUrlParams();
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [clearingSearch, setClearingSearch] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [toTest, setToTest] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const filters = {
    page: url.page,
    limit: toPageSize(url.get('limit')),
    search: url.get('search') || undefined,
    eventKey: url.get('eventKey') || undefined,
    enabled: oneOf(url.get('enabled'), ['true', 'false']),
  };
  // The URL changes a moment after a clear, so the box is emptied once the URL search is gone.
  if (clearingSearch && !filters.search) {
    setClearingSearch(false);
    setSearchResetKey((key) => key + 1);
  }
  const query = useApiQuery(`notification-templates:${JSON.stringify(filters)}`, () => fetchTemplates(filters));
  const events = useApiQuery('notification-events', fetchNotificationEvents);
  const overview = useApiQuery('notification-overview', fetchNotificationOverview);
  const counts = overview.status === 'success' ? overview.data : null;

  const eventName = (key) => events.data?.find((event) => event.key === key)?.name ?? key;
  const reloadAll = () => {
    query.reload();
    overview.reload();
  };

  async function run(template, work, success) {
    setBusyId(template.id);
    try {
      await work();
      toast.success(success);
      reloadAll();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  }

  const chips = [
    filters.search && { label: `Search: ${filters.search}`, clear: () => { setClearingSearch(true); url.set({ search: '' }); } },
    filters.eventKey && { label: `Event: ${eventName(filters.eventKey)}`, clear: () => url.set({ eventKey: '' }) },
    filters.enabled && { label: filters.enabled === 'true' ? 'Enabled' : 'Disabled', clear: () => url.set({ enabled: '' }) },
  ].filter(Boolean);
  const clearAll = () => {
    setClearingSearch(true);
    url.set({ search: '', eventKey: '', enabled: '' });
  };

  const columns = [
    {
      key: 'name',
      header: 'Template',
      cell: (t) => (
        <div className="min-w-0">
          <Link href={`/notifications/templates/${t.id}`} className="break-words font-semibold text-fg hover:text-primary hover:underline">{t.name}</Link>
          <span className="block font-mono text-[11px] font-normal text-muted">{t.key}</span>
        </div>
      ),
    },
    {
      key: 'event',
      header: 'Event',
      cell: (t) => <span className="text-sm">{eventName(t.eventKey)}</span>,
    },
    {
      key: 'message',
      header: 'Message',
      className: 'hidden lg:table-cell',
      cell: (t) => (
        <div className="max-w-sm">
          <p className="truncate font-medium text-fg" title={t.title}>{t.title}</p>
          {t.body ? <p className="line-clamp-2 text-xs text-muted">{t.body}</p> : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Sending',
      cell: (t) => (
        <Switch
          label={<>{t.isEnabled ? 'On' : 'Off'}<span className="sr-only">: {t.name}</span></>}
          checked={t.isEnabled}
          disabled={busyId === t.id}
          onChange={() => run(t, () => setTemplateEnabled(t.id, !t.isEnabled), t.isEnabled ? 'Template turned off.' : 'Template turned on. Any other template for this event was turned off.')}
        />
      ),
    },
    { key: 'updated', header: 'Updated', className: 'hidden xl:table-cell', cell: (t) => <span className="whitespace-nowrap text-xs text-muted">{formatDateTime(t.updatedAt)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (t) => (
        <div className="flex justify-end gap-1.5 md:!flex-nowrap">
          <Tooltip label="Edit">
            <Link href={`/notifications/templates/${t.id}`} aria-label={`Edit ${t.name}`} className={cn(ACTION, '!p-0 text-primary hover:bg-primary-soft')}>
              <Icon name="edit" className="h-[18px] w-[18px]" />
            </Link>
          </Tooltip>
          <Tooltip label="Duplicate">
            <button type="button" aria-label={`Duplicate ${t.name}`} disabled={busyId === t.id}
              onClick={() => run(t, () => duplicateTemplate(t.id), 'Template duplicated (disabled).')}
              className={cn(ACTION, 'text-muted hover:bg-bg hover:text-fg')}>
              <Icon name="copy" className="h-[18px] w-[18px]" />
            </button>
          </Tooltip>
          {admin.role === 'SUPER_ADMIN' ? (
            <Tooltip label="Send test">
              <button type="button" aria-label={`Send a test of ${t.name}`} onClick={() => setToTest(t)} className={cn(ACTION, 'text-muted hover:bg-bg hover:text-fg')}>
                <Icon name="send" className="h-[18px] w-[18px]" />
              </button>
            </Tooltip>
          ) : null}
          <Tooltip label="Delete">
            <button type="button" aria-label={`Delete ${t.name}`} onClick={() => setToDelete(t)} className={cn(ACTION, 'text-danger hover:bg-danger-soft')}>
              <Icon name="trash" className="h-[18px] w-[18px]" />
            </button>
          </Tooltip>
        </div>
      ),
    },
  ];

  const newButton = (
    <Link href="/notifications/templates/new" className={buttonClass({ variant: 'primary' })}>
      <Icon name="plus" className="h-4 w-4" /> New template
    </Link>
  );

  return (
    <>
      <PageHeader title="Notification templates" description="The wording for each event. Only one template per event can be enabled at a time." actions={newButton} />
      <NotificationsNav />

      <div className="mb-4 grid grid-cols-3 gap-3">
        <StatCard label="All templates" icon="template" value={counts?.templates} loading={!counts} active={!filters.enabled} onClick={() => url.set({ enabled: '' })} />
        <StatCard label="Enabled" icon="check" tone="success" value={counts?.enabledTemplates} loading={!counts} active={filters.enabled === 'true'} onClick={() => url.set({ enabled: 'true' })} />
        <StatCard label="Disabled" icon="eyeOff" tone="neutral" value={counts ? counts.templates - counts.enabledTemplates : undefined} loading={!counts} active={filters.enabled === 'false'} onClick={() => url.set({ enabled: 'false' })} />
      </div>

      <div className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <span aria-hidden="true" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted">Search</span>
            <SearchInput key={searchResetKey} label="Search templates" placeholder="Name, identifier or title" defaultValue={filters.search ?? ''}
              onSearch={(search) => url.set({ search }, { replace: true })} className="!max-w-none" />
          </div>
          <Dropdown label="Event" value={filters.eventKey ?? ''} onChange={(eventKey) => url.set({ eventKey })}
            options={[{ value: '', label: 'All events' }, ...(events.data ?? []).map((event) => ({ value: event.key, label: event.name }))]} />
          <Dropdown label="Status" value={filters.enabled ?? ''} options={ENABLED_OPTIONS} onChange={(enabled) => url.set({ enabled })} />
        </div>
        <FilterChips chips={chips} onClearAll={clearAll} />
      </div>

      {counts?.templates > 0 && chips.length === 0 ? <StillToWrite events={events.data ?? []} /> : null}

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(data) =>
          data.items.length === 0 ? (
            chips.length > 0 ? (
              <EmptyState icon="template" title="No templates match" message="Try a different search or filter." action={<Button onClick={clearAll}>Clear filters</Button>} />
            ) : (
              <QuickStart events={events.data ?? []} />
            )
          ) : null
        }>
        {(data) => (
          <DataTable
            caption="Notification templates"
            columns={columns}
            rows={data.items}
            getKey={(t) => t.id}
            footer={<Pagination className="" pagination={data.pagination} onPageChange={(page) => url.set({ page })} onLimitChange={(limit) => url.set({ limit })} />}
          />
        )}
      </QueryView>

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete template?"
        confirmLabel="Delete template"
        tone="danger"
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          await deleteTemplate(toDelete.id);
          toast.success('Template deleted. Past notifications keep their text.');
          reloadAll();
        }}>
        <p>
          “{toDelete?.name}” will stop sending. Notifications already sent or in a customer’s inbox are kept exactly as they were.
        </p>
      </ConfirmDialog>

      <TestSendModal template={toTest} onClose={() => setToTest(null)} />
    </>
  );
}

function TestSendModal({ template, onClose }) {
  return (
    <Modal open={template !== null} onClose={onClose} title="Send a test notification" description={template?.name}>
      <TestSendForm template={template} onClose={onClose} />
    </Modal>
  );
}

function TestSendForm({ template, onClose }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (!template) return;
    setBusy(true);
    setError('');
    try {
      await sendTestNotification(template.id, email.trim());
      toast.success('Test notification queued. It appears in that customer’s inbox and on their devices shortly.');
      onClose();
    } catch (caught) {
      setError(getErrorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <p className="text-sm text-muted">
        The template is filled in with sample data and sent to the devices of one customer account, marked “[Test]”. Use your own account.
      </p>
      <TextField label="Customer account email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} error={error || undefined} />
      <ModalActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="primary" loading={busy}>
          <Icon name="send" className="h-4 w-4" /> Send test
        </Button>
      </ModalActions>
    </form>
  );
}

/**
 * With no templates yet, the useful next step is one message per event. Each button opens the
 * editor with that event chosen and suggested wording ready.
 */
function QuickStart({ events }) {
  const needing = events.filter((event) => event.isEnabled && !event.templates.some((template) => template.isEnabled));
  const groups = [...new Set(needing.map((event) => event.group))];
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface p-5">
      <div>
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Icon name="template" />
          </span>
          <div>
            <p className="font-semibold text-fg">No templates yet</p>
            <p className="max-w-xl text-sm text-muted">A template is the message a customer gets when an event happens. Pick an event below to write its message; suggested wording is ready to edit.</p>
          </div>
        </div>
      </div>
      {groups.length > 0 ? (
        <div className="mt-4 space-y-3">
          {groups.map((group) => (
            <div key={group}>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted">{group}</p>
              <div className="flex flex-wrap gap-2">
                {needing.filter((event) => event.group === group).map((event) => (
                  <Link key={event.key} href={`/notifications/templates/new?event=${encodeURIComponent(event.key)}`} className={buttonClass({ size: 'sm' })}>
                    <Icon name="plus" className="h-3.5 w-3.5" /> {event.name}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Once some templates exist: the events that still send nothing, the next few one click away. */
function StillToWrite({ events }) {
  const needing = events.filter((event) => event.isEnabled && !event.templates.some((template) => template.isEnabled));
  if (needing.length === 0) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-warning/40 bg-warning-soft px-4 py-2.5">
      <span className="flex items-center gap-2 text-sm text-fg">
        <Icon name="alert" className="h-4 w-4 text-warning" />
        <span><strong>{needing.length}</strong> {needing.length === 1 ? 'event still sends' : 'events still send'} nothing. Next:</span>
      </span>
      {needing.slice(0, 3).map((event) => (
        <Link key={event.key} href={`/notifications/templates/new?event=${encodeURIComponent(event.key)}`} className={buttonClass({ size: 'sm' })}>
          <Icon name="plus" className="h-3.5 w-3.5" /> {event.name}
        </Link>
      ))}
      {needing.length > 3 ? (
        <Link href="/notifications/events?filter=silent" className="text-xs font-semibold text-primary hover:underline">See all {needing.length}</Link>
      ) : null}
    </div>
  );
}
