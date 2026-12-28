'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Icon } from '@/components/ui/icons';
import { PagedTable } from '@/components/ui/paged-table';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState, QueryView, TableSkeleton } from '@/components/ui/states';
import { ActiveBadge } from '@/components/ui/status-badge';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { useAdmin } from '@/features/auth/auth-context';
import { AddStaffDialog, ResetPasswordDialog, ROLE_INFO } from '@/features/staff/staff-dialogs';
import { PasswordConfirmDialog } from '@/features/staff/password-confirm-dialog';
import { SecurityActivity } from '@/features/staff/security-activity';
import { useApiQuery } from '@/hooks/use-api-query';
import { useNow } from '@/hooks/use-now';
import { fetchStaff, unlockStaffSignIn, updateStaff } from '@/services/api/admin-api';
import { cn } from '@/utils/cn';
import { formatDate, formatDateTime } from '@/utils/date';
import { timeAgo } from '@/utils/customer';

const ROLE_OPTIONS = [
  { value: 'all', label: 'All roles' },
  { value: 'SUPER_ADMIN', label: 'Super admin' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'RIDER', label: 'Rider' },
];
const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];
const ACTION = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface transition-colors disabled:opacity-50';
const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || '?';
const optionLabel = (options, value) => options.find((option) => option.value === value)?.label;
/** Until when this person's sign-in is locked after too many failed attempts, or null. */
const lockedUntil = (member, now) => (member.signInLockedUntil && new Date(member.signInLockedUntil) > now ? member.signInLockedUntil : null);

/** Staff logins for the admin panel. Super admins only; the server enforces this too. */
export function StaffPage() {
  const admin = useAdmin();

  if (admin.role !== 'SUPER_ADMIN') {
    return (
      <>
        <PageHeader title="Staff & access" description="Logins for the people who run the shop." />
        <EmptyState icon="staff" title="Super admins only" message="Only a super admin can add, change or deactivate staff logins." />
      </>
    );
  }
  return <StaffList currentAdminId={admin.id} />;
}

/** Extra things a super admin can allow one admin to do. Each switch is confirmed with a password. */
const PERMISSIONS = {
  canCheckLocations: {
    icon: 'location',
    badge: 'Checks locations',
    allow: 'Allow location checks',
    stop: 'Stop location checks',
    allowTitle: 'Allow this person to check locations?',
    stopTitle: 'Stop this person checking locations?',
    can: 'confirm order addresses',
    about: 'Some orders wait until someone calls the customer to confirm the address (their area delivers only within a distance of the shop, and they came without a map pin).',
  },
  canVerifyDeliveries: {
    icon: 'call',
    badge: 'Confirms deliveries',
    allow: 'Allow phone confirmation',
    stop: 'Stop phone confirmation',
    allowTitle: 'Allow this person to confirm deliveries by phone?',
    stopTitle: 'Stop this person confirming deliveries by phone?',
    can: 'confirm deliveries by phone',
    about: 'When a customer’s delivery code cannot be used, someone calls the customer to confirm that the goods arrived, and the order can then be delivered without the code.',
  },
};

function StaffList({ currentAdminId }) {
  const toast = useToast();
  const query = useApiQuery('staff', fetchStaff);
  const now = useNow(true, 60_000);
  const [isAdding, setIsAdding] = useState(false);
  const [resetting, setResetting] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [changingRole, setChangingRole] = useState(null);
  // Which extra permission is being switched, and for whom: { key, member }.
  const [toggling, setToggling] = useState(null);
  const permission = toggling ? PERMISSIONS[toggling.key] : null;
  const hasPermission = Boolean(toggling?.member[toggling.key]);
  const [activating, setActivating] = useState(null);
  const [unlocking, setUnlocking] = useState(null);
  // Bumped after each staff change, so the Security activity list shows the new entry.
  const [activityKey, setActivityKey] = useState(0);
  const changed = () => {
    query.reload();
    setActivityKey((key) => key + 1);
  };
  const [search, setSearch] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');

  // Switching a login back on is confirmed with your password too, like every other access change.
  const activate = (member) => setActivating(member);

  const all = query.status === 'success' ? query.data.items : [];
  const count = (test) => (query.status === 'success' ? all.filter(test).length : undefined);
  const term = search.trim().toLowerCase();
  const chips = [
    term && { label: `Search: ${search.trim()}`, clear: () => { setSearch(''); setSearchResetKey((key) => key + 1); } },
    role !== 'all' && { label: optionLabel(ROLE_OPTIONS, role), clear: () => setRole('all') },
    status !== 'all' && { label: optionLabel(STATUS_OPTIONS, status), clear: () => setStatus('all') },
  ].filter(Boolean);
  const clearFilters = () => {
    setSearch('');
    setSearchResetKey((key) => key + 1);
    setRole('all');
    setStatus('all');
  };
  const matches = (member) =>
    (role === 'all' || member.role === role) &&
    (status === 'all' || member.isActive === (status === 'active')) &&
    (!term || member.name.toLowerCase().includes(term) || member.email.toLowerCase().includes(term));

  const columns = [
    {
      key: 'name',
      header: 'Staff member',
      cell: (member) => (
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className={cn('hidden h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold md:flex', member.isActive ? 'bg-primary-soft text-primary' : 'bg-bg text-muted')}>
            {initials(member.name)}
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className="break-words font-semibold text-fg">{member.name}</span>
              {member.id === currentAdminId ? <Badge tone="info">You</Badge> : null}
            </p>
            <p className="break-all text-xs font-normal text-muted">{member.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      cell: (member) =>
        member.role === 'SUPER_ADMIN' ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-primary">
            <Icon name="staff" className="h-4 w-4" /> Super admin
          </span>
        ) : member.role === 'RIDER' ? (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-fg">
            <Icon name="delivery" className="h-4 w-4 text-muted" /> Rider
          </span>
        ) : (
          <span className="flex flex-col items-start gap-1">
            <span className="whitespace-nowrap text-sm text-fg">Admin</span>
            {Object.entries(PERMISSIONS).map(([key, permission]) => (member[key] ? <Badge key={key} tone="info">{permission.badge}</Badge> : null))}
          </span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (member) => {
        const until = lockedUntil(member, now);
        return (
          <span className="flex flex-col items-start gap-1">
            <ActiveBadge isActive={member.isActive} />
            {until ? <Badge tone="danger">Sign-in locked until {formatDateTime(until)}</Badge> : null}
          </span>
        );
      },
    },
    {
      key: 'last',
      header: 'Last sign-in',
      cell: (member) =>
        member.lastLoginAt ? (
          <div className="whitespace-nowrap" title={formatDateTime(member.lastLoginAt)}>
            <p className="text-fg">{timeAgo(member.lastLoginAt, now)}</p>
            <p className="text-xs text-muted">{formatDateTime(member.lastLoginAt)}</p>
          </div>
        ) : (
          <span className="text-muted">Never</span>
        ),
    },
    { key: 'added', header: 'Added', className: 'hidden xl:table-cell', cell: (member) => <span className="whitespace-nowrap text-xs text-muted">{formatDate(member.createdAt)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (member) => {
        const unlock = lockedUntil(member, now) ? (
          <Tooltip label="Unlock sign-in">
            <button type="button" aria-label={`Unlock sign-in for ${member.name}`} onClick={() => setUnlocking(member)} className={cn(ACTION, 'text-danger hover:bg-danger-soft')}>
              <Icon name="lock" className="h-[18px] w-[18px]" />
            </button>
          </Tooltip>
        ) : null;
        return member.id === currentAdminId ? (
          <div className="flex items-center justify-end gap-2">
            {unlock}
            <Link href="/profile" className="text-xs font-semibold text-primary hover:underline">Edit in My profile</Link>
          </div>
        ) : (
          <div className="flex justify-end gap-1.5 md:!flex-nowrap">
            {unlock}
            <Tooltip label="Reset password">
              <button type="button" aria-label={`Reset password for ${member.name}`} onClick={() => setResetting(member)} className={cn(ACTION, 'text-muted hover:bg-bg hover:text-fg')}>
                <Icon name="key" className="h-[18px] w-[18px]" />
              </button>
            </Tooltip>
            {member.role === 'ADMIN' ? Object.entries(PERMISSIONS).map(([key, permission]) => (
              <Tooltip key={key} label={member[key] ? permission.stop : permission.allow}>
                <button type="button" aria-label={`${member[key] ? permission.stop : permission.allow}: ${member.name}`}
                  onClick={() => setToggling({ key, member })} className={cn(ACTION, member[key] ? 'text-primary hover:bg-primary-soft' : 'text-muted hover:bg-bg hover:text-fg')}>
                  <Icon name={permission.icon} className="h-[18px] w-[18px]" />
                </button>
              </Tooltip>
            )) : null}
            <Tooltip label={member.role === 'ADMIN' ? 'Make super admin' : 'Make admin'}>
              <button type="button" aria-label={`${member.role === 'ADMIN' ? 'Make super admin' : 'Make admin'}: ${member.name}`}
                onClick={() => setChangingRole(member)} className={cn(ACTION, 'text-primary hover:bg-primary-soft')}>
                <Icon name="staff" className="h-[18px] w-[18px]" />
              </button>
            </Tooltip>
            {member.isActive ? (
              <Tooltip label="Deactivate">
                <button type="button" aria-label={`Deactivate ${member.name}`} onClick={() => setDeactivating(member)} className={cn(ACTION, 'text-danger hover:bg-danger-soft')}>
                  <Icon name="power" className="h-[18px] w-[18px]" />
                </button>
              </Tooltip>
            ) : (
              <Tooltip label="Activate">
                <button type="button" aria-label={`Activate ${member.name}`} onClick={() => activate(member)} className={cn(ACTION, 'text-success hover:bg-success-soft')}>
                  <Icon name="power" className={cn('h-[18px] w-[18px]')} />
                </button>
              </Tooltip>
            )}
          </div>
        );
      },
    },
  ];

  const promoting = changingRole?.role === 'ADMIN';

  return (
    <>
      <PageHeader
        title="Staff & access"
        description="Logins for the people who run the shop. Deactivating a login signs that person out at once."
        actions={
          <Button variant="primary" onClick={() => setIsAdding(true)}>
            <Icon name="plus" className="h-4 w-4" /> Add staff login
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard label="All logins" icon="customers" value={count(() => true)} loading={query.status === 'loading'} active={chips.length === 0} onClick={clearFilters} />
        <StatCard label="Super admins" icon="staff" value={count((member) => member.role === 'SUPER_ADMIN')} loading={query.status === 'loading'} active={role === 'SUPER_ADMIN'} onClick={() => setRole('SUPER_ADMIN')} />
        <StatCard label="Admins" icon="customers" tone="success" value={count((member) => member.role === 'ADMIN')} loading={query.status === 'loading'} active={role === 'ADMIN'} onClick={() => setRole('ADMIN')} />
        <StatCard label="Riders" icon="delivery" tone="info" value={count((member) => member.role === 'RIDER')} loading={query.status === 'loading'} active={role === 'RIDER'} onClick={() => setRole('RIDER')} />
        <StatCard label="Inactive" icon="eyeOff" tone="neutral" value={count((member) => !member.isActive)} loading={query.status === 'loading'} active={status === 'inactive'} onClick={() => setStatus('inactive')} />
      </div>

      <div className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <span aria-hidden="true" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted">Search</span>
            <SearchInput key={searchResetKey} label="Search staff" placeholder="Name or email" defaultValue={search} onSearch={setSearch} className="!max-w-none" />
          </div>
          <Dropdown label="Role" value={role} options={ROLE_OPTIONS} onChange={setRole} />
          <Dropdown label="Status" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
        </div>
        {chips.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span className="text-xs text-muted">Showing:</span>
            {chips.map((chip) => (
              <button key={chip.label} type="button" onClick={chip.clear} aria-label={`Remove filter ${chip.label}`} className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/15">
                {chip.label}
                <Icon name="close" className="h-3 w-3" />
              </button>
            ))}
            <Button variant="ghost" onClick={clearFilters}>Clear all</Button>
          </div>
        ) : null}
      </div>

      <QueryView query={query} skeleton={<TableSkeleton rows={3} />}>
        {(data) => {
          const rows = data.items.filter(matches);
          return rows.length === 0 ? (
            <EmptyState icon="staff" title="No staff match" message="Try a different name, email or filter." action={<Button onClick={clearFilters}>Clear filters</Button>} />
          ) : (
            <PagedTable caption="Staff logins" columns={columns} rows={rows} getKey={(member) => member.id} rowClassName={(member) => (member.isActive ? undefined : 'bg-bg/60')} />
          );
        }}
      </QueryView>

      <section aria-label="What each role can do" className="mt-4 grid gap-3 md:grid-cols-2">
        {Object.entries(ROLE_INFO).map(([key, info]) => (
          <div key={key} className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-3 shadow-sm">
            <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', key === 'SUPER_ADMIN' ? 'bg-primary-soft text-primary' : 'bg-success-soft text-success')}>
              <Icon name={key === 'SUPER_ADMIN' ? 'staff' : 'customers'} className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg">{info.label}</p>
              <p className="text-xs text-muted">{info.description}</p>
            </div>
          </div>
        ))}
      </section>

      <AddStaffDialog open={isAdding} onClose={() => setIsAdding(false)} onSaved={changed} />
      <ResetPasswordDialog staff={resetting} onClose={() => { setResetting(null); setActivityKey((key) => key + 1); }} />

      <PasswordConfirmDialog
        open={changingRole !== null}
        title={promoting ? 'Make this person a super admin?' : 'Make this person an admin?'}
        confirmLabel={promoting ? 'Make super admin' : 'Make admin'}
        tone={promoting ? 'danger' : 'primary'}
        onClose={() => setChangingRole(null)}
        onConfirm={async (currentPassword) => {
          if (!changingRole) return;
          await updateStaff(changingRole.id, { role: promoting ? 'SUPER_ADMIN' : 'ADMIN', currentPassword });
          toast.success(`${changingRole.name} is now ${promoting ? 'a super admin' : 'an admin'}, and was signed out to sign in again.`);
          changed();
        }}>
        <p>
          <strong>{changingRole?.name}</strong>{' '}
          {promoting
            ? 'will be able to manage staff logins, store settings and the Firebase connection.'
            : 'will keep running orders, products and stock, but can no longer manage staff logins or store settings.'}
        </p>
        <p>They are signed out everywhere at once and sign in again with the new role.</p>
      </PasswordConfirmDialog>

      <PasswordConfirmDialog
        open={toggling !== null}
        title={toggling ? (hasPermission ? permission.stopTitle : permission.allowTitle) : ''}
        confirmLabel={toggling ? (hasPermission ? permission.stop : permission.allow) : ''}
        onClose={() => setToggling(null)}
        onConfirm={async (currentPassword) => {
          if (!toggling) return;
          await updateStaff(toggling.member.id, { [toggling.key]: !hasPermission, currentPassword });
          toast.success(`${toggling.member.name} ${hasPermission ? 'can no longer' : 'can now'} ${permission.can}.`);
          changed();
        }}>
        <p>
          {permission?.about} <strong>{toggling?.member.name}</strong>{' '}
          {hasPermission ? 'will no longer be able to do this.' : 'will be able to do this. Each time is saved in the security activity.'}
        </p>
        <p>Super admins can always do it.</p>
      </PasswordConfirmDialog>

      <PasswordConfirmDialog
        open={deactivating !== null}
        title="Deactivate this login?"
        tone="danger"
        confirmLabel="Deactivate"
        onClose={() => setDeactivating(null)}
        onConfirm={async (currentPassword) => {
          if (!deactivating) return;
          await updateStaff(deactivating.id, { isActive: false, currentPassword });
          toast.success(`${deactivating.name} was signed out and can no longer sign in.`);
          changed();
        }}>
        <p>
          <strong>{deactivating?.name}</strong> is signed out now and cannot sign in until you activate the login again.
          Their name stays on the orders and stock changes they made.
        </p>
      </PasswordConfirmDialog>

      <PasswordConfirmDialog
        open={activating !== null}
        title="Activate this login again?"
        confirmLabel="Activate"
        onClose={() => setActivating(null)}
        onConfirm={async (currentPassword) => {
          if (!activating) return;
          await updateStaff(activating.id, { isActive: true, currentPassword });
          toast.success(`${activating.name} can sign in again.`);
          changed();
        }}>
        <p>
          <strong>{activating?.name}</strong> can sign in again with their existing password.
        </p>
      </PasswordConfirmDialog>

      <PasswordConfirmDialog
        open={unlocking !== null}
        title="Unlock sign-in?"
        confirmLabel="Unlock sign-in"
        onClose={() => setUnlocking(null)}
        onConfirm={async (currentPassword) => {
          if (!unlocking) return;
          await unlockStaffSignIn(unlocking.id, currentPassword);
          toast.success(`${unlocking.name} can sign in again now.`);
          changed();
        }}>
        <p>
          <strong>{unlocking?.name}</strong> was locked out after too many wrong passwords. Unlocking lets them sign in again
          right away.
        </p>
        <p>
          If they did not cause the failures themselves, someone may be guessing their password: consider resetting it.
          Addresses that kept failing stay blocked for a while either way.
        </p>
      </PasswordConfirmDialog>

      <SecurityActivity key={activityKey} staff={all} />
    </>
  );
}
