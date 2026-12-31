'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { DatePicker } from '@/components/ui/date-picker';
import { Dropdown } from '@/components/ui/dropdown';
import { Pagination, toPageSize } from '@/components/ui/pagination';
import { QueryView, TableSkeleton } from '@/components/ui/states';
import { ASSIST_REASON_LABEL } from '@/constants/delivery';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchSecurityEvents } from '@/services/api/admin-api';
import { formatDateTime } from '@/utils/date';

const ROLE = { SUPER_ADMIN: 'Super admin', ADMIN: 'Admin', RIDER: 'Rider' };
const ACTIONS = {
  STAFF_CREATED: { label: 'Login created', tone: 'success' },
  STAFF_ROLE_CHANGED: { label: 'Role changed', tone: 'warning' },
  STAFF_DEACTIVATED: { label: 'Login switched off', tone: 'danger' },
  STAFF_REACTIVATED: { label: 'Login switched on', tone: 'success' },
  STAFF_PASSWORD_RESET: { label: 'Password reset', tone: 'warning' },
  OWN_PASSWORD_CHANGED: { label: 'Own password changed', tone: 'info' },
  REAUTH_FAILED: { label: 'Wrong password confirming a change', tone: 'danger' },
  STAFF_LOGIN_LOCKED: { label: 'Sign-in locked after failures', tone: 'danger' },
  STAFF_LOGIN_UNLOCKED: { label: 'Sign-in unlocked', tone: 'warning' },
  SETTINGS_CHANGED: { label: 'Settings changed', tone: 'info' },
  NOTIFICATION_PROVIDER_CHANGED: { label: 'Push notification setup changed', tone: 'warning' },
  STAFF_PERMISSION_CHANGED: { label: 'Permission changed', tone: 'warning' },
  LOCATION_CHECKED: { label: 'Order address checked by phone', tone: 'info' },
  DELIVERY_VERIFICATION_ASSISTED: { label: 'Delivery confirmed by phone', tone: 'warning' },
  GOODS_CHECKED: { label: 'Refused goods checked', tone: 'info' },
  REPLACEMENT_LIMIT_OVERRIDDEN: { label: 'Extra replacement approved', tone: 'warning' },
  REPLACEMENT_SWAP_UNDONE: { label: 'Replacement delivery undone', tone: 'warning' },
};

const PERMISSION = { canCheckLocations: 'check order addresses', canVerifyDeliveries: 'confirm deliveries by phone' };

/** What changed, in a few words, from the entry's details (roles, flags, counts and setting names; never secrets). */
function describe(event) {
  const details = event.details ?? {};
  switch (event.action) {
    case 'STAFF_CREATED':
      return `As ${ROLE[details.role] ?? details.role}`;
    case 'STAFF_ROLE_CHANGED':
      return `${ROLE[details.from] ?? details.from} → ${ROLE[details.to] ?? details.to}, signed out`;
    case 'STAFF_DEACTIVATED':
    case 'STAFF_PASSWORD_RESET':
      return 'Signed out everywhere';
    case 'OWN_PASSWORD_CHANGED':
      return 'Other devices signed out';
    case 'STAFF_LOGIN_LOCKED':
      return `After ${details.failedAttempts} failed sign-ins`;
    case 'STAFF_LOGIN_UNLOCKED':
      return details.wasLocked ? `Cleared ${details.failedAttempts} failed sign-ins` : 'Was not locked';
    case 'SETTINGS_CHANGED':
      return [details.values, details.settings && `Changed: ${details.settings}`, details.cleared && `Reset to default: ${details.cleared}`]
        .filter(Boolean)
        .join(' · ');
    case 'STAFF_PERMISSION_CHANGED':
      return PERMISSION[details.permission] ? `${details.to ? 'May now' : 'May no longer'} ${PERMISSION[details.permission]}` : String(details.permission ?? '');
    case 'LOCATION_CHECKED':
      return details.note ? String(details.note) : '';
    case 'DELIVERY_VERIFICATION_ASSISTED':
      return [ASSIST_REASON_LABEL[details.reason] ?? details.reason, details.note].filter(Boolean).join(' · ');
    case 'GOODS_CHECKED':
      return [{ CANCEL: 'Order cancelled', WAIT_FOR_STOCK: 'Waiting for stock' }[details.decision] ?? 'Order kept', details.writtenOffUnits > 0 && `${details.writtenOffUnits} written off`, details.note].filter(Boolean).join(' · ');
    case 'REPLACEMENT_LIMIT_OVERRIDDEN':
      return `Replacement number ${details.replacementNumber} of the same item`;
    case 'REPLACEMENT_SWAP_UNDONE':
      return [{ SWAP_COMPLETED: 'Swap', OLD_ITEM_COLLECTED: 'Faulty item collected' }[details.undone] ?? 'Delivery', details.reason].filter(Boolean).join(' · ');
    case 'NOTIFICATION_PROVIDER_CHANGED':
      return [details.change, details.projectId && `project ${details.projectId}`].filter(Boolean).join(', ');
    default:
      return '';
  }
}

const person = (name, extra) => (name ? <span className="font-medium text-fg">{name}{extra ? <span className="block text-xs font-normal text-muted">{extra}</span> : null}</span> : <span className="text-muted">—</span>);

/**
 * The security audit log, read-only: who changed staff access, settings or the push setup, and failed
 * confirmations, sign-in lockouts and unlocks. Super admins only (the server refuses everyone else). Newest first, filtered by day,
 * action and staff member.
 */
export function SecurityActivity({ staff }) {
  const [filters, setFilters] = useState({ page: 1, limit: toPageSize(''), from: '', to: '', action: '', staffId: '' });
  const set = (changes) => setFilters((current) => ({ ...current, page: 1, ...changes }));
  const query = useApiQuery(`security-events:${JSON.stringify(filters)}`, (signal) => fetchSecurityEvents(filters, signal));
  const filtered = Boolean(filters.from || filters.to || filters.action || filters.staffId);

  const columns = [
    { key: 'when', header: 'When', cell: (event) => <span className="whitespace-nowrap">{formatDateTime(event.createdAt)}</span> },
    {
      key: 'what',
      header: 'What',
      cell: (event) => (
        <span className="flex flex-col items-start gap-1">
          <Badge tone={ACTIONS[event.action]?.tone ?? 'neutral'}>{ACTIONS[event.action]?.label ?? event.action}</Badge>
          {describe(event) ? <span className="text-xs text-muted">{describe(event)}</span> : null}
        </span>
      ),
    },
    { key: 'by', header: 'By', cell: (event) => person(event.actorName, event.actorRole ? ROLE[event.actorRole] : null) },
    { key: 'on', header: 'Account', cell: (event) => person(event.targetName, event.targetEmail) },
    { key: 'from', header: 'From', cell: (event) => <span className="font-mono text-xs text-muted">{event.ipAddress ?? '—'}</span> },
  ];

  return (
    <section aria-labelledby="security-activity-title" className="mt-8 space-y-3">
      <div>
        <h2 id="security-activity-title" className="text-lg font-bold text-fg">Security activity</h2>
        <p className="text-sm text-muted">Changes to staff access, settings and push setup, wrong passwords, and sign-in lockouts and unlocks. Kept permanently for the retention period; nobody can edit them.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <DatePicker label="From" labelStyle="filter" className="w-40" value={filters.from} max={filters.to || undefined} onChange={(from) => set({ from })} />
        <DatePicker label="To" labelStyle="filter" className="w-40" value={filters.to} min={filters.from || undefined} onChange={(to) => set({ to })} />
        <Dropdown label="Action" className="w-full sm:w-64" value={filters.action} onChange={(action) => set({ action })}
          options={[{ value: '', label: 'Any action' }, ...Object.entries(ACTIONS).map(([value, { label }]) => ({ value, label }))]} />
        <Dropdown label="Staff member" className="w-full sm:w-56" value={filters.staffId} onChange={(staffId) => set({ staffId })}
          options={[{ value: '', label: 'Anyone' }, ...staff.map((member) => ({ value: member.id, label: member.name }))]} />
        {filtered ? <Button variant="ghost" onClick={() => set({ from: '', to: '', action: '', staffId: '' })}>Clear</Button> : null}
      </div>
      <QueryView
        query={query}
        skeleton={<TableSkeleton rows={4} columns={5} />}
        empty={(data) => (data.items.length === 0 ? <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">{filtered ? 'No entries match these filters.' : 'No security activity yet.'}</p> : null)}>
        {(data) => (
          <DataTable
            caption="Security activity"
            stickyHeader={false}
            columns={columns}
            rows={data.items}
            getKey={(event) => event.id}
            footer={<Pagination className="" pagination={data.pagination} onPageChange={(page) => setFilters((current) => ({ ...current, page }))} onLimitChange={(limit) => set({ limit: toPageSize(limit) })} />}
          />
        )}
      </QueryView>
    </section>
  );
}
