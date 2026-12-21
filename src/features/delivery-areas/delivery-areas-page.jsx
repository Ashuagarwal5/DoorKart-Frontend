'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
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
import { DeliveryAreaFormDialog } from '@/features/delivery-areas/delivery-area-form-dialog';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchDeliveryAreas, updateDeliveryArea } from '@/services/api/admin-api';
import { getErrorMessage } from '@/services/api/api-error';
import { cn } from '@/utils/cn';
import { formatDate } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];
const CHARGE_OPTIONS = [
  { value: 'any', label: 'Any charge' },
  { value: 'free', label: 'Always free (₹0)' },
  { value: 'threshold', label: 'Free above an amount' },
  { value: 'charged', label: 'Always charged' },
];
const MINIMUM_OPTIONS = [
  { value: 'any', label: 'Any minimum' },
  { value: 'with', label: 'Has a minimum order' },
  { value: 'without', label: 'No minimum' },
];
const SORT_OPTIONS = [
  { value: 'name', label: 'Name A to Z' },
  { value: 'charge_asc', label: 'Lowest charge' },
  { value: 'charge_desc', label: 'Highest charge' },
  { value: 'updated', label: 'Recently changed' },
];

/** How an area charges: free always, free above an amount, or always charged. */
const chargeKind = (area) =>
  area.deliveryChargePaise === 0 ? 'free' : area.freeDeliveryThresholdPaise !== null ? 'threshold' : 'charged';

const SORTERS = {
  name: (a, b) => a.name.localeCompare(b.name),
  charge_asc: (a, b) => a.deliveryChargePaise - b.deliveryChargePaise || a.name.localeCompare(b.name),
  charge_desc: (a, b) => b.deliveryChargePaise - a.deliveryChargePaise || a.name.localeCompare(b.name),
  updated: (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt),
};

/** A square icon button in the actions column, the same as on Categories. */
const ACTION = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface transition-colors disabled:opacity-50';
const optionLabel = (options, value) => options.find((option) => option.value === value)?.label;


/** The pincodes an area serves and its radius, in a few words. Without pincodes it takes no orders. */
function describeCoverage(area) {
  const pincodes = area.pincodes ?? (area.pincode ? [area.pincode] : []);
  const list = pincodes.length === 0 ? 'No pincodes: takes no orders' : pincodes.length <= 3 ? `Pincode ${pincodes.join(', ')}` : `${pincodes.length} pincodes: ${pincodes.slice(0, 3).join(', ')}…`;
  return area.maxDeliveryRadiusKm ? `${list} · within ${area.maxDeliveryRadiusKm} km` : list;
}
export function DeliveryAreasPage() {
  const toast = useToast();
  const query = useApiQuery('delivery-areas', fetchDeliveryAreas);
  // `undefined`: dialog closed. `null`: creating. An area: editing it.
  const [editing, setEditing] = useState(undefined);
  const [deactivating, setDeactivating] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [search, setSearch] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [status, setStatus] = useState('all');
  const [charge, setCharge] = useState('any');
  const [minimum, setMinimum] = useState('any');
  const [sort, setSort] = useState('name');

  const setActive = async (area, isActive) => {
    await updateDeliveryArea(area.id, { isActive });
    toast.success(isActive ? `${area.name} is active again.` : `${area.name} is now inactive.`);
    query.reload();
  };

  const activate = async (area) => {
    setBusyId(area.id);
    try {
      await setActive(area, true);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  const all = query.status === 'success' ? query.data : [];
  const count = (test) => (query.status === 'success' ? all.filter(test).length : undefined);
  const term = search.trim().toLowerCase();
  const chips = [
    term && { label: `Search: ${search.trim()}`, clear: () => { setSearch(''); setSearchResetKey((key) => key + 1); } },
    status !== 'all' && { label: optionLabel(STATUS_OPTIONS, status), clear: () => setStatus('all') },
    charge !== 'any' && { label: optionLabel(CHARGE_OPTIONS, charge), clear: () => setCharge('any') },
    minimum !== 'any' && { label: optionLabel(MINIMUM_OPTIONS, minimum), clear: () => setMinimum('any') },
  ].filter(Boolean);
  const clearFilters = () => {
    setSearch('');
    setSearchResetKey((key) => key + 1);
    setStatus('all');
    setCharge('any');
    setMinimum('any');
  };
  const matches = (area) =>
    (status === 'all' || area.isActive === (status === 'active')) &&
    (charge === 'any' || chargeKind(area) === charge) &&
    (minimum === 'any' || (minimum === 'with') === (area.minimumOrderPaise !== null)) &&
    (!term || area.name.toLowerCase().includes(term) || (area.pincodes ?? (area.pincode ? [area.pincode] : [])).some((value) => value.includes(term)));

  const columns = [
    {
      key: 'name',
      header: 'Area',
      cell: (area) => (
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className={cn('hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg md:flex', area.isActive ? 'bg-primary-soft text-primary' : 'bg-bg text-muted')}>
            <Icon name="location" className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="break-words font-semibold text-fg">{area.name}</p>
            <p className="text-xs font-normal text-muted">{describeCoverage(area)}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'charge',
      header: 'Delivery charge',
      align: 'right',
      cell: (area) =>
        area.deliveryChargePaise === 0 ? <Badge tone="success">Free</Badge> : <span className="font-semibold text-fg">{formatCurrency(area.deliveryChargePaise)}</span>,
    },
    {
      key: 'free',
      header: 'Free delivery from',
      align: 'right',
      cell: (area) =>
        area.deliveryChargePaise === 0 ? (
          <span className="text-muted">Always free</span>
        ) : area.freeDeliveryThresholdPaise === null ? (
          <span className="text-muted">Never</span>
        ) : (
          formatCurrency(area.freeDeliveryThresholdPaise)
        ),
    },
    {
      key: 'minimum',
      header: 'Minimum order',
      align: 'right',
      cell: (area) => (area.minimumOrderPaise === null ? <span className="text-muted">None</span> : formatCurrency(area.minimumOrderPaise)),
    },
    { key: 'status', header: 'Status', className: 'md:pl-8', cell: (area) => <ActiveBadge isActive={area.isActive} /> },
    {
      key: 'updated',
      header: 'Last changed',
      className: 'hidden xl:table-cell',
      cell: (area) => <span className="whitespace-nowrap text-xs text-muted">{formatDate(area.updatedAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (area) => (
        <div className="flex justify-end gap-1.5 md:!flex-nowrap">
          <Tooltip label="Edit">
            <button type="button" aria-label={`Edit ${area.name}`} onClick={() => setEditing(area)} className={cn(ACTION, 'text-primary hover:bg-primary-soft')}>
              <Icon name="edit" className="h-[18px] w-[18px]" />
            </button>
          </Tooltip>
          {area.isActive ? (
            <Tooltip label="Deactivate">
              <button type="button" aria-label={`Deactivate ${area.name}`} onClick={() => setDeactivating(area)} className={cn(ACTION, 'text-danger hover:bg-danger-soft')}>
                <Icon name="power" className="h-[18px] w-[18px]" />
              </button>
            </Tooltip>
          ) : (
            <Tooltip label="Activate">
              <button type="button" aria-label={`Activate ${area.name}`} disabled={busyId === area.id} onClick={() => activate(area)} className={cn(ACTION, 'text-success hover:bg-success-soft')}>
                <Icon name="power" className={cn('h-[18px] w-[18px]', busyId === area.id && 'animate-pulse')} />
              </button>
            </Tooltip>
          )}
        </div>
      ),
    },
  ];

  const addButton = (
    <Button variant="primary" onClick={() => setEditing(null)}>
      <Icon name="plus" className="h-4 w-4" /> Add area
    </Button>
  );
  const noneActive = query.status === 'success' && all.length > 0 && !all.some((area) => area.isActive);

  return (
    <>
      <PageHeader
        title="Delivery areas"
        description="Where you deliver, and what it costs. Customers pick one of the active areas at checkout."
        actions={addButton}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="All areas" icon="location" value={count(() => true)} loading={query.status === 'loading'} active={chips.length === 0} onClick={clearFilters} />
        <StatCard label="Active" icon="check" tone="success" value={count((area) => area.isActive)} loading={query.status === 'loading'} active={status === 'active'} onClick={() => setStatus('active')} />
        <StatCard label="Inactive" icon="eyeOff" tone="neutral" value={count((area) => !area.isActive)} loading={query.status === 'loading'} active={status === 'inactive'} onClick={() => setStatus('inactive')} />
        <StatCard label="Always free" icon="delivery" tone="warning" value={count((area) => area.deliveryChargePaise === 0)} loading={query.status === 'loading'} active={charge === 'free'} onClick={() => setCharge('free')} />
      </div>

      {noneActive ? (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          <Icon name="alert" className="mt-0.5 h-4 w-4" />
          No area is active, so customers cannot place orders. Activate at least one area.
        </p>
      ) : null}

      <div className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="sm:col-span-2">
            <span aria-hidden="true" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted">Search</span>
            <SearchInput key={searchResetKey} label="Search delivery areas" placeholder="Name or pincode" defaultValue={search} onSearch={setSearch} className="!max-w-none" />
          </div>
          <Dropdown label="Status" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
          <Dropdown label="Delivery charge" value={charge} options={CHARGE_OPTIONS} onChange={setCharge} />
          <Dropdown label="Minimum order" value={minimum} options={MINIMUM_OPTIONS} onChange={setMinimum} />
          <Dropdown label="Sort by" value={sort} options={SORT_OPTIONS} onChange={setSort} />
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

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(areas) =>
          areas.length === 0 ? (
            <EmptyState icon="delivery" title="No delivery areas yet" message="Customers cannot place orders until at least one area is active." action={addButton} />
          ) : null
        }>
        {(areas) => {
          const rows = areas.filter(matches).sort(SORTERS[sort]);
          return rows.length === 0 ? (
            <EmptyState icon="delivery" title="No areas match" message="Try a different name, pincode or filter." action={<Button onClick={clearFilters}>Clear filters</Button>} />
          ) : (
            <PagedTable
              caption="Delivery areas"
              columns={columns}
              rows={rows}
              getKey={(area) => area.id}
              rowClassName={(area) => (area.isActive ? undefined : 'bg-bg/60')}
            />
          );
        }}
      </QueryView>

      <DeliveryAreaFormDialog
        open={editing !== undefined}
        area={editing ?? null}
        onClose={() => setEditing(undefined)}
        onSaved={query.reload}
      />

      <ConfirmDialog
        open={deactivating !== null}
        title="Deactivate this delivery area?"
        confirmLabel="Deactivate"
        tone="danger"
        onClose={() => setDeactivating(null)}
        onConfirm={async () => {
          if (deactivating) {
            await setActive(deactivating, false);
          }
        }}>
        <p>
          Customers will no longer be able to order for <strong>{deactivating?.name}</strong>. Orders already placed are
          not affected, and you can activate it again at any time.
        </p>
      </ConfirmDialog>
    </>
  );
}
