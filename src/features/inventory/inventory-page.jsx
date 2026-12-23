'use client';

import Link from 'next/link';
import { useState } from 'react';

import { ProductThumb } from '@/components/products/product-thumb';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Icon } from '@/components/ui/icons';
import { Dropdown } from '@/components/ui/dropdown';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination, toPageSize } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState, QueryView, TableSkeleton } from '@/components/ui/states';
import { ActiveBadge } from '@/components/ui/status-badge';
import { AdjustStockDialog } from '@/features/inventory/adjust-stock-dialog';
import { StockMeter } from '@/features/inventory/stock-meter';
import { WaitingBadge } from '@/features/inventory/waiting-badge';
import { CategoryChip, productKindLabel } from '@/features/products/product-table';
import { useApiQuery } from '@/hooks/use-api-query';
import { useUrlParams } from '@/hooks/use-url-params';
import { orderCategories } from '@/features/categories/category-tree';
import { fetchCategories, fetchProducts } from '@/services/api/admin-api';
import { cn } from '@/utils/cn';

const SORTS = [
  { value: '', label: 'Newest first' },
  { value: 'waiting_desc', label: 'Most customers waiting' },
  { value: 'available_asc', label: 'Emptiest shelves first' },
  { value: 'stock_asc', label: 'Least on hand' },
  { value: 'stock_desc', label: 'Most on hand' },
  { value: 'name_asc', label: 'Name A to Z' },
];
/** What each stock status means for the three stock query parameters. */
const STATUS_PARAMS = {
  '': { lowStock: '', outOfStock: '' },
  in: { lowStock: 'false', outOfStock: '' },
  low: { lowStock: 'true', outOfStock: 'false' },
  out: { lowStock: '', outOfStock: 'true' },
};
const STATUS_OPTIONS = [
  { value: '', label: 'Any stock status' },
  { value: 'in', label: 'In stock' },
  { value: 'low', label: 'Running low' },
  { value: 'out', label: 'Out of stock' },
];
const ACTIVE_OPTIONS = [
  { value: '', label: 'Active and hidden' },
  { value: 'true', label: 'Active only' },
  { value: 'false', label: 'Hidden only' },
];


/** What a Restock fills in: enough units to get back to three times the alert level. */
function restockPreset(product) {
  const wanted = Math.max(product.lowStockThreshold * 3 - product.availableQuantity, 1);
  return { delta: `+${wanted}`, note: 'New shipment received' };
}

const DOT = { danger: 'bg-danger', warning: 'bg-warning', success: 'bg-success' };

function StockBadge({ tone, text }) {
  return (
    <Badge tone={tone}>
      <span aria-hidden="true" className={`mr-1.5 h-1.5 w-1.5 rounded-full ${DOT[tone]}`} />
      {text}
    </Badge>
  );
}

/** How many stocked products there are in all, how many are low (out included), and how many are out. */
async function fetchStockCounts() {
  const [all, low, out] = await Promise.all([
    fetchProducts({ kind: 'STANDARD', limit: 1 }),
    fetchProducts({ kind: 'STANDARD', lowStock: true, limit: 1 }),
    fetchProducts({ kind: 'STANDARD', outOfStock: true, limit: 1 }),
  ]);
  return { all: all.pagination.total, low: low.pagination.total, out: out.pagination.total };
}

export function InventoryPage() {
  const url = useUrlParams();
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [adjusting, setAdjusting] = useState(null);

  // "true" shows products that are low or out, "false" the ones with healthy stock.
  const stockFilter = url.get('lowStock');
  const outOnly = url.get('outOfStock') === 'true';
  const lowStockOnly = stockFilter === 'true' && !outOnly;
  const healthyOnly = stockFilter === 'false';
  const stockStatus = outOnly ? 'out' : lowStockOnly ? 'low' : healthyOnly ? 'in' : '';
  const reservedOnly = url.get('hasReserved') === 'true';
  const sortRaw = url.get('sort');
  const sort = SORTS.some((option) => option.value === sortRaw) ? sortRaw : '';
  const activeRaw = url.get('isActive');
  const isActive = activeRaw === 'true' || activeRaw === 'false' ? activeRaw : '';
  const filters = {
    kind: 'STANDARD',
    page: url.page,
    limit: toPageSize(url.get('limit')),
    search: url.get('search') || undefined,
    lowStock: lowStockOnly || (stockFilter === 'true' && !outOnly) ? true : healthyOnly ? false : undefined,
    outOfStock: outOnly ? true : undefined,
    categoryId: url.get('categoryId') || undefined,
    isActive: isActive === '' ? undefined : isActive === 'true',
    hasReserved: reservedOnly ? true : undefined,
    sort: sort || undefined,
  };
  const query = useApiQuery(`inventory:${JSON.stringify(filters)}`, () => fetchProducts(filters));
  const counts = useApiQuery('inventory-counts', fetchStockCounts);
  const categories = useApiQuery('categories', fetchCategories);
  const filterCount = [filters.search, lowStockOnly, healthyOnly, outOnly, reservedOnly, filters.categoryId, isActive].filter((value) => Boolean(value)).length;
  const hasFilters = filterCount > 0;
  const total = counts.data?.all ?? 0;
  const out = counts.data?.out ?? 0;
  const low = Math.max((counts.data?.low ?? 0) - out, 0);
  const healthy = Math.max(total - low - out, 0);
  const share = (count) => (total > 0 ? (count / total) * 100 : 0);
  const categoryOptions = [
    { value: '', label: 'All categories' },
    ...(categories.status === 'success' ? orderCategories(categories.data).map(({ category, label }) => ({ value: category.id, label })) : []),
  ];

  const clearFilters = () => {
    setSearchResetKey((key) => key + 1);
    url.set({ search: '', lowStock: '', outOfStock: '', categoryId: '', isActive: '', hasReserved: '' });
  };

  const columns = [
    {
      key: 'name',
      header: 'Product',
      cell: (product) => (
        <div className="flex items-center gap-3">
          <ProductThumb url={product.images.find((media) => media.mediaType === 'IMAGE')?.url} alt="" className="h-11 w-11 rounded-lg border border-line 2xl:h-14 2xl:w-14" />
          <div className="min-w-0">
            <Link href={`/products/${product.id}/edit`} className="line-clamp-2 break-words font-semibold text-fg hover:text-primary hover:underline">
              {product.name}
            </Link>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal text-muted">
              {product.isActive ? null : <ActiveBadge isActive={false} />}
              <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-[11px]">{product.sku}</span>
              <span>{productKindLabel(product)}</span>
              <WaitingBadge count={product.waitingCount} />
            </p>
          </div>
        </div>
      ),
    },
    { key: 'category', header: 'Category', className: 'hidden 2xl:table-cell', cell: (product) => <CategoryChip product={product} /> },
    { key: 'stock', header: 'On hand', align: 'right', cell: (product) => <span className="font-semibold">{product.stockQuantity}</span> },
    {
      key: 'reserved',
      header: 'Reserved',
      align: 'right',
      cell: (product) => <span className={product.reservedQuantity ? 'font-semibold text-warning' : 'text-muted'}>{product.reservedQuantity}</span>,
    },
    { key: 'available', header: 'Available stock', className: 'md:pl-8', cell: (product) => <StockMeter product={product} /> },
    {
      key: 'status',
      header: 'Status',
      cell: (product) =>
        product.availableQuantity <= 0 ? <StockBadge tone="danger" text="Out of stock" /> : product.isLowStock ? <StockBadge tone="warning" text="Low stock" /> : <StockBadge tone="success" text="In stock" />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (product) => (
        product.availableQuantity <= product.lowStockThreshold ? (
          <Button size="sm" variant="primary" aria-label={`Restock ${product.name}`} className="w-full md:w-auto" onClick={() => setAdjusting({ product, preset: restockPreset(product) })}>
            <Icon name="plus" className="h-4 w-4" /> Restock
          </Button>
        ) : (
          <Button size="sm" aria-label={`Adjust stock for ${product.name}`} className="w-full md:w-auto" onClick={() => setAdjusting({ product, preset: null })}>
            <Icon name="edit" className="h-4 w-4 text-primary" /> Adjust stock
          </Button>
        )
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Stock on hand, what open orders have reserved, and what is available to sell."
      />

      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="All stocked products" icon="inventory" value={counts.data?.all} loading={counts.status === 'loading'} active={!lowStockOnly && !healthyOnly && !outOnly} onClick={() => url.set({ lowStock: '', outOfStock: '' })} />
        <StatCard label="In stock" icon="check" tone="success" value={counts.data ? healthy : undefined} loading={counts.status === 'loading'} active={healthyOnly} onClick={() => url.set({ lowStock: 'false', outOfStock: '' })} />
        <StatCard label="Running low" icon="alert" tone="warning" value={counts.data ? low : undefined} loading={counts.status === 'loading'} active={lowStockOnly} onClick={() => url.set({ lowStock: 'true', outOfStock: 'false' })} />
        <StatCard label="Out of stock" icon="close" tone="danger" value={counts.data ? out : undefined} loading={counts.status === 'loading'} active={outOnly} onClick={() => url.set({ lowStock: '', outOfStock: 'true' })} />
      </div>

      {counts.data && total > 0 ? (
        <div className="mb-5 rounded-2xl border border-line bg-surface px-4 py-3 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <p className="font-semibold text-fg">Stock health</p>
            <p className="text-muted">
              {low + out === 0 ? 'Everything is above its alert level.' : `${low + out} of ${total} products need attention.`}
            </p>
          </div>
          <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-line" role="img" aria-label={`${healthy} in stock, ${low} running low, ${out} out of stock, of ${total} products`}>
            <div className="h-full bg-success transition-[width] duration-500" style={{ width: `${share(healthy)}%` }} />
            <div className="h-full bg-warning transition-[width] duration-500" style={{ width: `${share(low)}%` }} />
            <div className="h-full bg-danger transition-[width] duration-500" style={{ width: `${share(out)}%` }} />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-success" />In stock · {healthy}</span>
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-warning" />Running low · {low}</span>
            <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-danger" />Out of stock · {out}</span>
          </div>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput
          key={searchResetKey}
          label="Search inventory"
          placeholder="Search by name, brand or SKU…"
          defaultValue={filters.search ?? ''}
          onSearch={(search) => url.set({ search }, { replace: true })}
          className="sm:w-72"
        />
        <Dropdown label="Category" hideLabel className="w-full sm:w-52" value={filters.categoryId ?? ''} options={categoryOptions} onChange={(categoryId) => url.set({ categoryId })} />
        <Dropdown label="Stock status" hideLabel className="w-full sm:w-44" value={stockStatus} options={STATUS_OPTIONS} onChange={(value) => url.set(STATUS_PARAMS[value] ?? STATUS_PARAMS[''])} />
        <Dropdown label="Visibility" hideLabel className="w-full sm:w-44" value={isActive} options={ACTIVE_OPTIONS} onChange={(value) => url.set({ isActive: value })} />
        <button
          type="button"
          aria-pressed={reservedOnly}
          onClick={() => url.set({ hasReserved: reservedOnly ? '' : 'true' })}
          className={cn('inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors', reservedOnly ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface text-fg hover:border-primary/40')}>
          <Icon name="orders" className="h-4 w-4" /> Held by open orders
        </button>
        {hasFilters ? (
          <Button variant="ghost" onClick={clearFilters}>
            Clear {filterCount} {filterCount === 1 ? 'filter' : 'filters'}
          </Button>
        ) : null}
        <div className="flex items-center gap-2 sm:ml-auto">
          <span className="hidden text-xs text-muted lg:inline">Sort by</span>
          <Dropdown label="Sort by" hideLabel className="w-full sm:w-52" value={sort} options={SORTS} onChange={(value) => url.set({ sort: value })} />
        </div>
      </div>

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon={lowStockOnly && !filters.search ? 'check' : 'inventory'}
              title={lowStockOnly && !filters.search ? 'No products are running low' : healthyOnly && !filters.search ? 'Nothing is fully in stock' : hasFilters ? 'No products match' : 'No products yet'}
              message={
                lowStockOnly && !filters.search
                  ? 'Every product has more available units than its low stock threshold.'
                  : hasFilters ? 'Try a different search or clear the filters.' : 'Stock appears here once you add products.'
              }
              action={hasFilters ? <Button onClick={clearFilters}>Show all products</Button> : undefined}
            />
          ) : null
        }>
        {(data) => (
          <>
            <DataTable
              caption="Inventory"
              columns={columns}
              rows={data.items}
              rowClassName={(product) => (product.availableQuantity <= 0 ? 'bg-danger-soft/20' : undefined)}
              getKey={(product) => product.id}
              footer={<Pagination className="" pagination={data.pagination} onPageChange={(page) => url.set({ page })} onLimitChange={(limit) => url.set({ limit })} />}
            />
          </>
        )}
      </QueryView>

      <AdjustStockDialog
        product={adjusting?.product ?? null}
        preset={adjusting?.preset ?? null}
        onClose={() => setAdjusting(null)}
        onAdjusted={() => {
          query.reload();
          counts.reload();
        }}
      />
    </>
  );
}
