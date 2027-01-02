'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dropdown } from '@/components/ui/dropdown';
import { PagedTable } from '@/components/ui/paged-table';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput } from '@/components/ui/search-input';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState, QueryView, TableSkeleton } from '@/components/ui/states';
import { ActiveBadge } from '@/components/ui/status-badge';
import { useToast } from '@/components/ui/toast';
import { CategoryFormDialog } from '@/features/categories/category-form-dialog';
import { buildTree, flattenTree, MAX_DEPTH, subtreeIds } from '@/features/categories/category-tree';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchCategories, updateCategory } from '@/services/api/admin-api';
import { getErrorMessage } from '@/services/api/api-error';
import { cn } from '@/utils/cn';

const LEVEL_OPTIONS = [
  { value: 'all', label: 'Every level' },
  { value: '1', label: 'Level 1 (main)' },
  { value: '2', label: 'Level 2' },
  { value: '3', label: 'Level 3' },
  { value: '4', label: 'Level 4 and deeper' },
];
const levelMatches = (level, depth) => level === 'all' || (level === '4' ? depth >= 4 : depth === Number(level));
const STATUS_OPTIONS = [
  { value: 'all', label: 'Any status' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];
const PRODUCT_OPTIONS = [
  { value: 'any', label: 'Any products' },
  { value: 'with', label: 'Has products' },
  { value: 'empty', label: 'No products yet' },
];
const IMAGE_OPTIONS = [
  { value: 'any', label: 'Any picture' },
  { value: 'with', label: 'Has a picture' },
  { value: 'without', label: 'No picture yet' },
];
const SORT_OPTIONS = [
  { value: 'order', label: 'Display order' },
  { value: 'name', label: 'Name A to Z' },
  { value: 'most', label: 'Most products' },
  { value: 'fewest', label: 'Fewest products' },
];
const SORTERS = {
  order: null,
  name: (a, b) => a.name.localeCompare(b.name),
  most: (a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name),
  fewest: (a, b) => a.productCount - b.productCount || a.name.localeCompare(b.name),
};

const ACTION = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface transition-colors disabled:opacity-50';

const productsText = (count) => `${count} ${count === 1 ? 'product' : 'products'}`;
const productsHref = (category) => `/products?categoryId=${encodeURIComponent(category.id)}`;

/** The category's picture, or its first letter when it has none (or the address is broken). */
function CategoryImage({ category, depth }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const size = depth > 1 ? 'h-9 w-9 text-sm' : 'h-11 w-11 text-lg 2xl:h-14 2xl:w-14';
  if (!category.imageUrl || failedUrl === category.imageUrl) {
    return (
      <span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center rounded-lg border border-line bg-primary-soft font-bold uppercase text-primary', size)}>
        {category.name.charAt(0)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={category.imageUrl} alt="" loading="lazy" onError={() => setFailedUrl(category.imageUrl)} className={cn('shrink-0 rounded-lg border border-line bg-bg object-cover', size)} />
  );
}

/** Picture, name and slug. Any category with subcategories can be opened and closed; each level is indented further. */
function CategoryName({ row, onToggle, showPath }) {
  const { category, depth, path, childTotal, isOpen, canToggle } = row;
  return (
    <div className="flex items-center gap-3" style={{ paddingLeft: `${Math.min(depth - 1, 6) * 1.5}rem` }}>
      {childTotal > 0 ? (
        <button type="button" disabled={!canToggle} aria-expanded={isOpen} aria-label={`${isOpen ? 'Hide' : 'Show'} subcategories of ${category.name}`} onClick={() => onToggle(category.id)} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-bg disabled:opacity-50">
          <Icon name="chevronRight" className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-90 text-primary')} />
        </button>
      ) : (
        <span aria-hidden="true" className="hidden w-8 shrink-0 md:block" />
      )}
      <CategoryImage category={category} depth={depth} />
      <div className="min-w-0">
        {showPath && depth > 1 ? <p className="mb-0.5 break-words text-[11px] text-muted">{path.slice(0, -1).join(' › ')}</p> : null}
        <p className={cn('break-words', depth > 1 ? 'font-medium' : 'font-bold', category.isActive ? 'text-fg' : 'text-muted')}>{category.name}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal text-muted">
          <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-[11px]">/{category.slug}</span>
          <span className="rounded bg-bg px-1.5 py-0.5 text-[11px]">Level {depth}</span>
          {childTotal > 0 ? <span>{childTotal} {childTotal === 1 ? 'subcategory' : 'subcategories'}</span> : null}
        </p>
      </div>
    </div>
  );
}

export function CategoriesPage() {
  const toast = useToast();
  const query = useApiQuery('categories', fetchCategories);
  // `undefined`: dialog closed. Otherwise `{ category }` to edit, or `{ category: null, parentId }` to create.
  const [dialog, setDialog] = useState(undefined);
  const [deactivating, setDeactivating] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [search, setSearch] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [status, setStatus] = useState('all');
  const [level, setLevel] = useState('all');
  const [addAnother, setAddAnother] = useState(0);
  const [created, setCreated] = useState([]);
  const [parentId, setParentId] = useState('');
  const [productFilter, setProductFilter] = useState('any');
  const [imageFilter, setImageFilter] = useState('any');
  const [sort, setSort] = useState('order');
  const [collapsed, setCollapsed] = useState(() => new Set());

  const setActive = async (category, isActive) => {
    await updateCategory(category.id, { isActive });
    toast.success(isActive ? `${category.name} is active again.` : `${category.name} is now inactive.`);
    query.reload();
  };

  const activate = async (category) => {
    setBusyId(category.id);
    try {
      await setActive(category, true);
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
    status !== 'all' && { label: STATUS_OPTIONS.find((option) => option.value === status).label, clear: () => setStatus('all') },
    level !== 'all' && { label: LEVEL_OPTIONS.find((option) => option.value === level).label, clear: () => setLevel('all') },
    parentId && { label: `Inside ${all.find((category) => category.id === parentId)?.name ?? 'a category'}`, clear: () => setParentId('') },
    productFilter !== 'any' && { label: PRODUCT_OPTIONS.find((option) => option.value === productFilter).label, clear: () => setProductFilter('any') },
    imageFilter !== 'any' && { label: IMAGE_OPTIONS.find((option) => option.value === imageFilter).label, clear: () => setImageFilter('any') },
  ].filter(Boolean);
  const isFiltering = chips.length > 0;
  const matches = (category) =>
    (status === 'all' || category.isActive === (status === 'active')) &&
    (productFilter === 'any' || (productFilter === 'with') === category.productCount > 0) &&
    (imageFilter === 'any' || (imageFilter === 'with') === Boolean(category.imageUrl)) &&
    (!term || category.name.toLowerCase().includes(term) || category.slug.includes(term));
  const tree = buildTree(all);
  const allNodes = flattenTree(tree);
  const parents = allNodes.filter((node) => node.children.length > 0);
  const parentOptions = [{ value: '', label: 'Anywhere' }, ...parents.map((node) => ({ value: node.category.id, label: node.path.join(' › ') }))];
  const scopeIds = parentId ? new Set(subtreeIds(allNodes.find((node) => node.category.id === parentId) ?? { category: { id: parentId }, children: [] })) : null;

  const clearFilters = () => {
    setSearch('');
    setStatus('all');
    setLevel('all');
    setParentId('');
    setProductFilter('any');
    setImageFilter('any');
    setSearchResetKey((key) => key + 1);
  };

  const toggle = (id) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const columns = [
    { key: 'name', header: 'Category', className: 'md:w-2/5', cell: (row) => <CategoryName row={row} onToggle={toggle} showPath={isFiltering} /> },
    {
      key: 'description',
      header: 'Description',
      className: 'hidden 2xl:table-cell',
      cell: ({ category }) => (category.description ? <p className="line-clamp-2 max-w-md text-muted">{category.description}</p> : <span className="text-muted">—</span>),
    },
    { key: 'order', header: 'Order', align: 'right', cell: ({ category }) => category.displayOrder },
    {
      key: 'products',
      header: 'Products',
      align: 'right',
      cell: ({ category, allProducts }) => (
        <span className="inline-flex flex-col items-end gap-0.5">
        <Link href={productsHref(category)} aria-label={`${productsText(category.productCount)} in ${category.name}`} className="inline-block min-w-10 rounded-full bg-bg px-2.5 py-0.5 text-center font-semibold text-primary ring-1 ring-line hover:bg-primary-soft">
          {category.productCount}
        </Link>
        {allProducts > category.productCount ? <span className="text-[11px] text-muted">{allProducts} in all levels</span> : null}
        </span>
      ),
    },
    { key: 'status', header: 'Status', className: 'md:pl-8', cell: ({ category }) => <ActiveBadge isActive={category.isActive} /> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: ({ category, depth }) => (
        <div className="flex justify-end gap-1.5">
          {depth >= MAX_DEPTH ? (
            <span aria-hidden="true" className="hidden w-8 md:block" />
          ) : (
            <button type="button" title="Add subcategory" aria-label={`Add a subcategory under ${category.name}`} onClick={() => setDialog({ category: null, parentId: category.id })} className={cn(ACTION, 'text-muted hover:bg-bg hover:text-fg')}>
              <Icon name="plus" className="h-[18px] w-[18px]" />
            </button>
          )}
          <button type="button" title="Edit" aria-label={`Edit ${category.name}`} onClick={() => setDialog({ category })} className={cn(ACTION, 'text-primary hover:bg-primary-soft')}>
            <Icon name="edit" className="h-[18px] w-[18px]" />
          </button>
          {category.isActive ? (
            <button type="button" title="Deactivate" aria-label={`Deactivate ${category.name}`} onClick={() => setDeactivating(category)} className={cn(ACTION, 'text-danger hover:bg-danger-soft')}>
              <Icon name="power" className="h-[18px] w-[18px]" />
            </button>
          ) : (
            <button type="button" title="Activate" aria-label={`Activate ${category.name}`} disabled={busyId === category.id} onClick={() => activate(category)} className={cn(ACTION, 'text-success hover:bg-success-soft')}>
              <Icon name="power" className={cn('h-[18px] w-[18px]', busyId === category.id && 'animate-pulse')} />
            </button>
          )}
        </div>
      ),
    },
  ];

  const addButton = (
    <Button variant="primary" onClick={() => setDialog({ category: null })}>
      <Icon name="plus" className="h-4 w-4" /> Add category
    </Button>
  );

  return (
    <>
      <PageHeader title="Categories" description="How products are grouped in the shop. Lower display numbers show first." actions={addButton} />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="All categories" icon="categories" value={count(() => true)} active={!isFiltering} onClick={clearFilters} />
        <StatCard label="Active" icon="check" tone="success" value={count((category) => category.isActive)} active={status === 'active'} onClick={() => setStatus('active')} />
        <StatCard label="Inactive" icon="eyeOff" tone="neutral" value={count((category) => !category.isActive)} active={status === 'inactive'} onClick={() => setStatus('inactive')} />
        <StatCard label="No products yet" icon="products" tone="warning" value={count((category) => category.productCount === 0)} active={productFilter === 'empty'} onClick={() => setProductFilter('empty')} />
      </div>

      <div className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full min-w-48 flex-1 sm:basis-48">
            <span aria-hidden="true" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted">Search</span>
            <SearchInput key={searchResetKey} label="Search categories" placeholder="Name or URL handle…" defaultValue={search} onSearch={setSearch} className="w-full" />
          </div>
          <Dropdown label="Level" className="w-full sm:w-44" value={level} options={LEVEL_OPTIONS} onChange={setLevel} />
          <Dropdown label="Inside" className="w-full sm:w-56" value={parentId} options={parentOptions} onChange={setParentId} />
          <Dropdown label="Status" className="w-full sm:w-36" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
          <Dropdown label="Products" className="w-full sm:w-40" value={productFilter} options={PRODUCT_OPTIONS} onChange={setProductFilter} />
          <Dropdown label="Picture" className="w-full sm:w-40" value={imageFilter} options={IMAGE_OPTIONS} onChange={setImageFilter} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          {chips.length > 0 ? (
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
            <span className="text-xs text-muted">Showing every category. Use the filters to narrow the list.</span>
          )}
          <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
            <span className="text-xs text-muted">Sort by</span>
            <Dropdown label="Sort by" hideLabel className="min-w-44 flex-1 sm:w-44 sm:flex-none" value={sort} options={SORT_OPTIONS} onChange={setSort} />
            <Button size="sm" disabled={isFiltering} onClick={() => setCollapsed(new Set())}>Expand all</Button>
            <Button size="sm" disabled={isFiltering} onClick={() => setCollapsed(new Set(parents.map((node) => node.category.id)))}>Collapse all</Button>
          </div>
        </div>
      </div>

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(categories) =>
          categories.length === 0 ? (
            <EmptyState icon="categories" title="No categories yet" message="Products belong to a category, so add one first." action={addButton} />
          ) : null
        }>
        {() => {
          // A parent stays on screen while any of its subcategories match, to keep their context.
          const sorter = SORTERS[sort];
          const sorted = (nodes) => (sorter ? [...nodes].sort((x, y) => sorter(x.category, y.category)) : nodes);
          // A category stays on screen while anything below it matches, so its place in the tree is clear.
          const visible = (node) => {
            const kids = sorted(node.children).map(visible).filter(Boolean);
            const self = matches(node.category) && levelMatches(level, node.depth) && (!scopeIds || (scopeIds.has(node.category.id) && node.category.id !== parentId));
            return self || kids.length > 0 ? { node, kids } : null;
          };
          const roots = sorted(tree).map(visible).filter(Boolean);

          if (roots.length === 0) {
            return <EmptyState icon="search" title="No categories match" message="Try a different search or clear the filters." action={<Button onClick={clearFilters}>Clear filters</Button>} />;
          }

          const totalOf = (node) => flattenTree([node]).reduce((sum, entry) => sum + entry.category.productCount, 0);
          const rows = [];
          const walk = ({ node, kids }) => {
            const isOpen = isFiltering || !collapsed.has(node.category.id);
            rows.push({ category: node.category, depth: node.depth, path: node.path, childTotal: node.children.length, isOpen, canToggle: !isFiltering, allProducts: totalOf(node) });
            if (isOpen) kids.forEach(walk);
          };
          roots.forEach(walk);

          return <PagedTable caption="Categories" columns={columns} rows={rows} getKey={(row) => row.category.id} rowClassName={(row) => (row.depth > 1 ? 'bg-bg/40' : undefined)} />;
        }}
      </QueryView>

      <CategoryFormDialog
        open={dialog !== undefined}
        formKey={addAnother}
        category={dialog?.category ?? null}
        defaultParentId={dialog?.parentId}
        categories={[...all, ...created.filter((item) => !all.some((existing) => existing.id === item.id))]}
        onClose={() => setDialog(undefined)}
        onSaved={(saved, { addInside } = {}) => {
          query.reload();
          if (addInside && saved) {
            // Build a chain quickly: the next form opens with the new category already chosen as parent.
            setCreated((list) => [...list, saved]);
            setAddAnother((count) => count + 1);
            setDialog({ category: null, parentId: saved.id });
          }
        }}
      />

      <ConfirmDialog
        open={deactivating !== null}
        title="Deactivate this category?"
        confirmLabel="Deactivate"
        tone="danger"
        onClose={() => setDeactivating(null)}
        onConfirm={async () => {
          if (deactivating) {
            await setActive(deactivating, false);
          }
        }}>
        <p>
          <strong>{deactivating?.name}</strong>
          {(deactivating?.productCount ?? 0) > 0
            ? ` and all ${deactivating?.productCount} of its products will be hidden from customers.`
            : ' will be hidden from customers.'}
          {(deactivating?.childCount ?? 0) > 0 ? ` Its ${deactivating?.childCount} subcategories will be deactivated too.` : ''}{' '}
          Nothing is deleted, and you can activate it again at any time.
        </p>
      </ConfirmDialog>
    </>
  );
}
