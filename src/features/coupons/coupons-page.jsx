'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { PagedTable } from '@/components/ui/paged-table';
import { SearchInput } from '@/components/ui/search-input';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState, QueryView, TableSkeleton } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { Tooltip } from '@/components/ui/tooltip';
import { useAdmin } from '@/features/auth/auth-context';
import { CouponFormDialog } from '@/features/coupons/coupon-form-dialog';
import { describeDiscount, describeRules, GROUPS, STATUS } from '@/features/coupons/coupon-model';
import { useApiQuery } from '@/hooks/use-api-query';
import { deleteCoupon, fetchCoupons, updateCoupon } from '@/services/api/admin-api';
import { getErrorMessage } from '@/services/api/api-error';
import { cn } from '@/utils/cn';
import { formatDayKey } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

/** A square icon button in the actions column, the same as on Categories. */
const ACTION = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface transition-colors disabled:opacity-50';

function Uses({ coupon }) {
  const share = Math.min(100, Math.round((coupon.usedCount / coupon.maxUses) * 100));
  return (
    <div className="ml-auto w-28">
      <p className="tabular-nums">
        <span className="font-semibold text-fg">{coupon.usedCount}</span> <span className="text-muted">of {coupon.maxUses}</span>
      </p>
      <div aria-hidden="true" className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

/** Coupons: codes that take money off an order at website checkout. */
export function CouponsPage() {
  const toast = useToast();
  // The server refuses changes from anyone else too.
  const canEdit = useAdmin()?.role === 'SUPER_ADMIN';
  const query = useApiQuery('coupons', fetchCoupons);
  // `undefined`: dialog closed. `null`: creating. A coupon: editing it.
  const [editing, setEditing] = useState(undefined);
  const [stopping, setStopping] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [group, setGroup] = useState('all');
  const [search, setSearch] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);

  const setActive = async (coupon, isActive) => {
    await updateCoupon(coupon.id, { isActive });
    toast.success(isActive ? `${coupon.code} is on again.` : `${coupon.code} is off.`);
    query.reload();
  };
  const turnOn = async (coupon) => {
    setBusyId(coupon.id);
    try {
      await setActive(coupon, true);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  const all = query.status === 'success' ? query.data : [];
  const inGroup = (coupon, name) => name === 'all' || GROUPS[name].includes(coupon.status);
  const count = (name) => (query.status === 'success' ? all.filter((coupon) => inGroup(coupon, name)).length : undefined);
  const term = search.trim().toUpperCase();
  const clearFilters = () => {
    setGroup('all');
    setSearch('');
    setSearchResetKey((key) => key + 1);
  };

  const columns = [
    {
      key: 'code',
      header: 'Coupon',
      cell: (coupon) => (
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-dashed border-primary/50 bg-primary-soft px-2 py-0.5 font-mono text-sm font-semibold text-primary">{coupon.code}</span>
            {coupon.isPublic ? null : <Badge>Private</Badge>}
          </p>
          <p className="mt-1.5 font-semibold text-fg">{describeDiscount(coupon)}</p>
          <p className="text-xs font-normal text-muted">{describeRules(coupon)}</p>
        </div>
      ),
    },
    {
      key: 'dates',
      header: 'Dates',
      cell: (coupon) => (
        <span className="whitespace-nowrap">
          {formatDayKey(coupon.startsOn)}
          <span className="block text-muted">to {formatDayKey(coupon.endsOn)}</span>
        </span>
      ),
    },
    { key: 'uses', header: 'Used', align: 'right', cell: (coupon) => <Uses coupon={coupon} /> },
    {
      key: 'given',
      header: 'Discount given',
      align: 'right',
      cell: (coupon) => (
        <div>
          <p className="font-semibold tabular-nums text-fg">{formatCurrency(coupon.discountGivenPaise)}</p>
          {coupon.usedCount > 0 ? <p className="text-xs text-muted">on orders of {formatCurrency(coupon.salesPaise)}</p> : null}
        </div>
      ),
    },
    { key: 'status', header: 'Status', cell: (coupon) => <Badge tone={STATUS[coupon.status].tone}>{STATUS[coupon.status].label}</Badge> },
    ...(canEdit
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right',
            cell: (coupon) => (
              <div className="flex justify-end gap-1.5 md:!flex-nowrap">
                <Tooltip label="Edit">
                  <button type="button" aria-label={`Edit ${coupon.code}`} onClick={() => setEditing(coupon)} className={cn(ACTION, 'text-primary hover:bg-primary-soft')}>
                    <Icon name="edit" className="h-[18px] w-[18px]" />
                  </button>
                </Tooltip>
                {coupon.status === 'ENDED' ? null : coupon.isActive ? (
                  <Tooltip label="Switch off">
                    <button type="button" aria-label={`Switch off ${coupon.code}`} onClick={() => setStopping(coupon)} className={cn(ACTION, 'text-danger hover:bg-danger-soft')}>
                      <Icon name="power" className="h-[18px] w-[18px]" />
                    </button>
                  </Tooltip>
                ) : (
                  <Tooltip label="Switch on">
                    <button type="button" aria-label={`Switch on ${coupon.code}`} disabled={busyId === coupon.id} onClick={() => turnOn(coupon)} className={cn(ACTION, 'text-success hover:bg-success-soft')}>
                      <Icon name="power" className={cn('h-[18px] w-[18px]', busyId === coupon.id && 'animate-pulse')} />
                    </button>
                  </Tooltip>
                )}
                {coupon.termsLocked ? null : (
                  <Tooltip label="Delete">
                    <button type="button" aria-label={`Delete ${coupon.code}`} onClick={() => setDeleting(coupon)} className={cn(ACTION, 'text-danger hover:bg-danger-soft')}>
                      <Icon name="trash" className="h-[18px] w-[18px]" />
                    </button>
                  </Tooltip>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  const createButton = canEdit ? (
    <Button variant="primary" onClick={() => setEditing(null)}>
      <Icon name="plus" className="h-4 w-4" /> Create coupon
    </Button>
  ) : null;

  return (
    <>
      <PageHeader
        title="Coupons"
        description={canEdit ? 'Codes that take money off an order at website checkout. One per order.' : 'Codes that take money off an order at website checkout. Only the super admin can change them.'}
        actions={createButton}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="All coupons" icon="coupon" value={count('all')} loading={query.status === 'loading'} active={group === 'all'} onClick={clearFilters} />
        <StatCard label="Active" icon="check" tone="success" value={count('active')} loading={query.status === 'loading'} active={group === 'active'} onClick={() => setGroup('active')} />
        <StatCard label="Scheduled" icon="calendar" tone="warning" value={count('scheduled')} loading={query.status === 'loading'} active={group === 'scheduled'} onClick={() => setGroup('scheduled')} />
        <StatCard label="Ended or off" icon="power" tone="neutral" value={count('stopped')} loading={query.status === 'loading'} active={group === 'stopped'} onClick={() => setGroup('stopped')} />
      </div>

      {all.length > 5 ? (
        <div className="mb-4 max-w-sm">
          <SearchInput key={searchResetKey} label="Search coupons" placeholder="Code" defaultValue={search} onSearch={setSearch} />
        </div>
      ) : null}

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(coupons) =>
          coupons.length === 0 ? (
            <EmptyState icon="coupon" title="No coupons yet" message="A coupon gives customers a reason to place a first order, or to come back for a festival." action={createButton} />
          ) : null
        }>
        {(coupons) => {
          const rows = coupons.filter((coupon) => inGroup(coupon, group) && (!term || coupon.code.includes(term)));
          return rows.length === 0 ? (
            <EmptyState icon="coupon" title="No coupons match" message="Try another code or group." action={<Button onClick={clearFilters}>Show all coupons</Button>} />
          ) : (
            <PagedTable caption="Coupons" columns={columns} rows={rows} getKey={(coupon) => coupon.id} rowClassName={(coupon) => (GROUPS.stopped.includes(coupon.status) ? 'bg-bg/60' : undefined)} />
          );
        }}
      </QueryView>

      <CouponFormDialog open={editing !== undefined} coupon={editing ?? null} onClose={() => setEditing(undefined)} onSaved={query.reload} />

      <ConfirmDialog open={stopping !== null} title="Switch off this coupon?" confirmLabel="Switch off" tone="danger" onClose={() => setStopping(null)} onConfirm={() => setActive(stopping, false)}>
        <p>
          Customers can no longer use <strong>{stopping?.code}</strong>. Orders already placed keep their discount, and you can switch it on again.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this coupon?"
        confirmLabel="Delete"
        tone="danger"
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          await deleteCoupon(deleting.id);
          toast.success(`${deleting.code} deleted.`);
          query.reload();
        }}>
        <p>
          <strong>{deleting?.code}</strong> has never been used. Deleting it cannot be undone.
        </p>
      </ConfirmDialog>
    </>
  );
}
