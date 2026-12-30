'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button, buttonClass } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dropdown } from '@/components/ui/dropdown';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination, toPageSize } from '@/components/ui/pagination';
import { SearchInput } from '@/components/ui/search-input';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState, QueryView, TableSkeleton } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { useApiQuery } from '@/hooks/use-api-query';
import { useUrlParams } from '@/hooks/use-url-params';
import { orderCategories } from '@/features/categories/category-tree';
import { CategoryReplacementDialog } from '@/features/products/category-replacement-dialog';
import { ProductTable } from '@/features/products/product-table';
import { ProductViewDialog } from '@/features/products/product-view-dialog';
import { fetchCategories, fetchProductBrands, fetchProducts, updateProduct } from '@/services/api/admin-api';
import { parseRupeesToPaise } from '@/utils/money';
import { getErrorMessage } from '@/services/api/api-error';
import { cn } from '@/utils/cn';

/** The headline tiles. Each one sets a single filter, and "All products" clears them all. */
const TILES = [
  { key: 'all', label: 'All products', icon: 'products', tone: 'primary', params: {}, api: {} },
  { key: 'active', label: 'Active', icon: 'check', tone: 'success', params: { status: 'active' }, api: { isActive: true } },
  { key: 'inactive', label: 'Inactive', icon: 'eyeOff', tone: 'neutral', params: { status: 'inactive' }, api: { isActive: false } },
  { key: 'low', label: 'Low stock', icon: 'alert', tone: 'warning', params: { stock: 'low' }, api: { lowStock: true } },
  { key: 'out', label: 'Out of stock', icon: 'close', tone: 'neutral', params: { stock: 'out' }, api: { outOfStock: true } },
  { key: 'sale', label: 'On sale now', icon: 'star', tone: 'success', params: { sale: 'on' }, api: { onSale: true } },
];

const STATUS_OPTIONS = [{ value: '', label: 'Any visibility' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive (hidden)' }];
const STOCK_OPTIONS = [{ value: '', label: 'Any stock' }, { value: 'in', label: 'In stock' }, { value: 'low', label: 'Running low' }, { value: 'out', label: 'Out of stock' }];
const SALE_OPTIONS = [{ value: '', label: 'Any price' }, { value: 'on', label: 'On sale now' }, { value: 'off', label: 'Not on sale' }];
const KIND_OPTIONS = [{ value: '', label: 'Every type' }, { value: 'STANDARD', label: 'Single products' }, { value: 'COMBO', label: 'Combo packs' }];
const FEATURED_OPTIONS = [{ value: '', label: 'Featured or not' }, { value: 'yes', label: 'Featured only' }, { value: 'no', label: 'Not featured' }];
const PICTURE_OPTIONS = [{ value: '', label: 'Any picture' }, { value: 'none', label: 'No picture yet' }, { value: 'has', label: 'Has a picture' }];
const SORT_OPTIONS = [
  { value: '', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name_asc', label: 'Name A to Z' },
  { value: 'name_desc', label: 'Name Z to A' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'available_asc', label: 'Lowest stock first' },
  { value: 'stock_desc', label: 'Most stock first' },
];

const allowed = (options, value) => (options.some((option) => option.value === value) ? value : '');
const labelOf = (options, value) => options.find((option) => option.value === value)?.label;

/** Turns what is in the address bar into what the server is asked for. */
function toApiFilters(params) {
  const api = {};
  if (params.status) api.isActive = params.status === 'active';
  if (params.stock === 'low') api.lowStock = true;
  if (params.stock === 'out') api.outOfStock = true;
  if (params.stock === 'in') api.outOfStock = false;
  if (params.sale) api.onSale = params.sale === 'on';
  if (params.kind) api.kind = params.kind;
  if (params.featured) api.featured = params.featured === 'yes';
  if (params.picture) api.noImage = params.picture === 'none';
  if (params.brand) api.brand = params.brand;
  const min = params.minPrice ? parseRupeesToPaise(params.minPrice) : null;
  const max = params.maxPrice ? parseRupeesToPaise(params.maxPrice) : null;
  if (min !== null) api.minPrice = min;
  if (max !== null) api.maxPrice = max;
  if (params.sort) api.sort = params.sort;
  return api;
}

/** The number on each tile: one tiny request each, reading only the total. */
async function fetchTileCounts() {
  const totals = await Promise.all(TILES.map((tile) => fetchProducts({ ...tile.api, limit: 1 })));
  return Object.fromEntries(TILES.map((tile, index) => [tile.key, totals[index].pagination.total]));
}

/** A rupee box that applies when you leave it or press Enter, so typing never fires a request per key. */
function PriceBox({ label, value, onCommit }) {
  const [text, setText] = useState(value);
  const bad = text.trim() !== '' && parseRupeesToPaise(text) === null;
  const commit = () => {
    if (!bad && text.trim() !== value) onCommit(text.trim());
  };
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">{label}</span>
      <span className={cn('flex min-h-11 w-full items-center gap-1 rounded-lg border bg-surface px-3', bad ? 'border-danger' : 'border-line')}>
        <span aria-hidden="true" className="text-sm text-muted">₹</span>
        <input
          inputMode="decimal"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => { if (event.key === 'Enter') commit(); }}
          placeholder="Any"
          aria-invalid={bad || undefined}
          className="w-full min-w-0 bg-transparent text-sm text-fg outline-none"
        />
      </span>
    </label>
  );
}

export function   ProductsPage() {
  const url = useUrlParams();
  const toast = useToast();
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [deactivating, setDeactivating] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [settingReplacement, setSettingReplacement] = useState(false);
  const [busyIds, setBusyIds] = useState(() => new Set());
  const [density, setDensity] = useState('comfortable');
  const [priceResetKey, setPriceResetKey] = useState(0);

  const params = {
    status: allowed(STATUS_OPTIONS, url.get('status')),
    stock: allowed(STOCK_OPTIONS, url.get('stock')),
    sale: allowed(SALE_OPTIONS, url.get('sale')),
    kind: allowed(KIND_OPTIONS, url.get('kind')),
    featured: allowed(FEATURED_OPTIONS, url.get('featured')),
    picture: allowed(PICTURE_OPTIONS, url.get('picture')),
    sort: allowed(SORT_OPTIONS, url.get('sort')),
    brand: url.get('brand'),
    minPrice: parseRupeesToPaise(url.get('minPrice')) === null ? '' : url.get('minPrice'),
    maxPrice: parseRupeesToPaise(url.get('maxPrice')) === null ? '' : url.get('maxPrice'),
  };
  const filters = {
    page: url.page,
    limit: toPageSize(url.get('limit')),
    search: url.get('search') || undefined,
    categoryId: url.get('categoryId') || undefined,
    ...toApiFilters(params),
  };
  const query = useApiQuery(`products:${JSON.stringify(filters)}`, () => fetchProducts(filters));
  const counts = useApiQuery('product-counts', fetchTileCounts);
  const categories = useApiQuery('categories', fetchCategories);
  const brands = useApiQuery('product-brands', fetchProductBrands);

  const categoryName = categories.status === 'success' ? categories.data.find((category) => category.id === filters.categoryId)?.name : undefined;
  const chips = [
    filters.search && { label: `Search: ${filters.search}`, clear: () => { setSearchResetKey((key) => key + 1); url.set({ search: '' }); } },
    filters.categoryId && { label: `Category: ${categoryName ?? 'selected'}`, clear: () => url.set({ categoryId: '' }) },
    params.brand && { label: `Brand: ${params.brand}`, clear: () => url.set({ brand: '' }) },
    params.status && { label: labelOf(STATUS_OPTIONS, params.status), clear: () => url.set({ status: '' }) },
    params.stock && { label: labelOf(STOCK_OPTIONS, params.stock), clear: () => url.set({ stock: '' }) },
    params.sale && { label: labelOf(SALE_OPTIONS, params.sale), clear: () => url.set({ sale: '' }) },
    params.kind && { label: labelOf(KIND_OPTIONS, params.kind), clear: () => url.set({ kind: '' }) },
    params.featured && { label: labelOf(FEATURED_OPTIONS, params.featured), clear: () => url.set({ featured: '' }) },
    params.picture && { label: labelOf(PICTURE_OPTIONS, params.picture), clear: () => url.set({ picture: '' }) },
    (params.minPrice || params.maxPrice) && { label: `Price ${params.minPrice ? '₹' + params.minPrice : 'any'} – ${params.maxPrice ? '₹' + params.maxPrice : 'any'}`, clear: () => { setPriceResetKey((key) => key + 1); url.set({ minPrice: '', maxPrice: '' }); } },
  ].filter(Boolean);
  const hasFilters = chips.length > 0;

  const clearFilters = () => {
    setSearchResetKey((key) => key + 1);
    setPriceResetKey((key) => key + 1);
    url.set({ search: '', categoryId: '', status: '', stock: '', sale: '', kind: '', featured: '', picture: '', brand: '', minPrice: '', maxPrice: '', sort: '' });
  };

  // A tile is lit when it is the only filter, and "All products" when there are none.
  const tileActive = (tile) => (tile.key === 'all'
    ? !hasFilters
    : Object.entries(tile.params).every(([key, value]) => params[key] === value) && chips.length === 1);

  const setActive = async (product, isActive) => {
    await updateProduct(product.id, { isActive });
    toast.success(isActive ? `${product.name} is active again.` : `${product.name} is now inactive.`);
    query.reload();
    counts.reload();
  };

  const activate = async (product) => {
    setBusyIds((current) => new Set(current).add(product.id));
    try {
      await setActive(product, true);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusyIds((current) => {
        const next = new Set(current);
        next.delete(product.id);
        return next;
      });
    }
  };

  const categoryOptions = [
    { value: '', label: 'All categories' },
    ...(categories.status === 'success'
      ? orderCategories(categories.data).map(({ category, label }) => ({ value: category.id, label }))
      : []),
  ];

  const brandOptions = [
    { value: '', label: 'All brands' },
    ...(brands.status === 'success' ? brands.data.map((brand) => ({ value: brand, label: brand })) : []),
  ];

  return (
    <>
      <PageHeader
        title="Products"
        description="Everything the shop sells. Inactive products are hidden from customers."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setSettingReplacement(true)} className="gap-2">
              <Icon name="refresh" className="h-4 w-4" />Replacement by category
            </Button>
            <Link href="/products/new" className={buttonClass({ variant: 'primary' })}>
              <Icon name="plus" className="h-4 w-4" />Add product
            </Link>
          </div>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        {TILES.map((tile) => (
          <StatCard
            key={tile.key}
            label={tile.label}
            icon={tile.icon}
            tone={tile.tone}
            value={counts.data?.[tile.key]}
            loading={counts.status === 'loading'}
            active={tileActive(tile)}
            onClick={() => (tile.key === 'all' ? clearFilters() : url.set(tile.params))}
          />
        ))}
      </div>

      <div className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-6">
          <div className="sm:col-span-2">
            <span aria-hidden="true" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted">Search</span>
            <SearchInput
              key={searchResetKey}
              label="Search products"
              placeholder="Name, brand or SKU…"
              defaultValue={filters.search ?? ''}
              onSearch={(search) => url.set({ search }, { replace: true })}
              className="w-full"
            />
          </div>
          <Dropdown label="Category" value={filters.categoryId ?? ''} options={categoryOptions} onChange={(categoryId) => url.set({ categoryId })} />
          <Dropdown label="Brand" value={params.brand} options={brandOptions} onChange={(brand) => url.set({ brand })} />
          <Dropdown label="Visibility" value={params.status} options={STATUS_OPTIONS} onChange={(status) => url.set({ status })} />
          <Dropdown label="Stock" value={params.stock} options={STOCK_OPTIONS} onChange={(stock) => url.set({ stock })} />
          <Dropdown label="Sale" value={params.sale} options={SALE_OPTIONS} onChange={(sale) => url.set({ sale })} />
          <Dropdown label="Type" value={params.kind} options={KIND_OPTIONS} onChange={(kind) => url.set({ kind })} />
          <Dropdown label="Featured" value={params.featured} options={FEATURED_OPTIONS} onChange={(featured) => url.set({ featured })} />
          <Dropdown label="Picture" value={params.picture} options={PICTURE_OPTIONS} onChange={(picture) => url.set({ picture })} />
          <PriceBox key={`min${priceResetKey}`} label="Price from" value={params.minPrice} onCommit={(minPrice) => url.set({ minPrice })} />
          <PriceBox key={`max${priceResetKey}`} label="Price to" value={params.maxPrice} onCommit={(maxPrice) => url.set({ maxPrice })} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          {hasFilters ? (
            <>
              <span className="text-xs text-muted">Showing:</span>
              {chips.map((chip) => (
                <button key={chip.label} type="button" onClick={chip.clear} aria-label={`Remove filter ${chip.label}`} className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/15">
                  {chip.label}
                  <Icon name="close" className="h-3 w-3" />
                </button>
              ))}
              <Button variant="ghost" onClick={clearFilters}>Clear all</Button>
            </>
          ) : (
            <span className="text-xs text-muted">Showing every product. Use the filters to narrow the list.</span>
          )}
          <Dropdown label="Sort by" hideLabel className="ml-auto w-52" value={params.sort} options={SORT_OPTIONS} onChange={(sort) => url.set({ sort })} />
          <div role="group" aria-label="Row density" className="hidden rounded-lg border border-line bg-surface p-1 lg:flex">
            {[['compact', 'Compact'], ['comfortable', 'Comfortable']].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={density === value}
                onClick={() => setDensity(value)}
                className={cn('rounded-md px-3 py-1 text-xs font-semibold', density === value ? 'bg-primary-soft text-primary' : 'text-muted hover:text-fg')}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon={hasFilters ? 'search' : 'products'}
              title={hasFilters ? 'No products match these filters' : 'No products yet'}
              message={hasFilters ? 'Try a different search or clear the filters.' : 'Add your first product to start selling.'}
              action={
                hasFilters ? (
                  <Button onClick={clearFilters}>Clear filters</Button>
                ) : (
                  <Link href="/products/new" className={buttonClass({ variant: 'primary' })}>
                    Add a product
                  </Link>
                )
              }
            />
          ) : null
        }>
        {(data) => (
          <>
            <div className="rounded-2xl border border-line bg-surface shadow-sm">
              <div className="overflow-hidden rounded-2xl xl:overflow-visible">
              <ProductTable
                rows={data.items}
                density={density}
                busyIds={busyIds}
                onView={setViewing}
                onActivate={activate}
                onDeactivate={setDeactivating}
              />
              </div>
              <Pagination
                className="border-t border-line px-5 py-3"
                pagination={data.pagination}
                onPageChange={(page) => url.set({ page })}
                onLimitChange={(size) => url.set({ limit: size })}
              />
            </div>
          </>
        )}
      </QueryView>

      <CategoryReplacementDialog open={settingReplacement} onClose={() => setSettingReplacement(false)} categories={categoryOptions.slice(1)} onSaved={query.reload} />

      <ProductViewDialog product={viewing} onClose={() => setViewing(null)} />

      <ConfirmDialog
        open={deactivating !== null}
        title="Deactivate this product?"
        confirmLabel="Deactivate"
        tone="danger"
        onClose={() => setDeactivating(null)}
        onConfirm={async () => {
          if (deactivating) {
            await setActive(deactivating, false);
          }
        }}>
        <p>
          <strong>{deactivating?.name}</strong> will be hidden from customers and cannot be ordered. Existing orders are
          not affected, and you can activate it again at any time.
        </p>
      </ConfirmDialog>
    </>
  );
}
