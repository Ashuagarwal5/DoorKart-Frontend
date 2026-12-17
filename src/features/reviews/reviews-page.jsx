'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button, buttonClass } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable } from '@/components/ui/data-table';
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
import { fetchReviews, moderateReview } from '@/services/api/reviews-api';
import { cn } from '@/utils/cn';
import { formatDate, formatDateTime } from '@/utils/date';

import { ManualReviewDialog } from './manual-review-dialog';
import { StarRating } from './star-rating';

const STATUSES = ['PENDING', 'PUBLISHED', 'HIDDEN', 'REJECTED'];
const STATUS_LABEL = { PENDING: 'Needs approval', PUBLISHED: 'Published', HIDDEN: 'Hidden', REJECTED: 'Rejected' };
const STATUS_TONE = { PENDING: 'warning', PUBLISHED: 'success', HIDDEN: 'neutral', REJECTED: 'danger' };

const ORIGIN_OPTIONS = [
  { value: '', label: 'All origins' },
  { value: 'CUSTOMER', label: 'Customer' },
  { value: 'ADMIN_ENTERED', label: 'Shop-entered' },
  { value: 'IMPORTED', label: 'Imported' },
];
const VERIFIED_OPTIONS = [
  { value: '', label: 'Any' },
  { value: 'true', label: 'Verified purchase' },
  { value: 'false', label: 'Unverified or attributed' },
];
/** Deleted reviews are hidden unless asked for; "all" is sent to the server as no filter. */
const DELETED_OPTIONS = [
  { value: 'false', label: 'Hide deleted' },
  { value: 'true', label: 'Deleted only' },
  { value: 'all', label: 'Include deleted' },
];

/** What each moderation action is called, and how serious it looks. */
const ACTIONS = {
  approve: { label: 'Approve', icon: 'check', done: 'approved', tone: 'primary', verb: 'Publish this review on the product page?' },
  restore: { label: 'Restore', icon: 'eye', done: 'restored', tone: 'primary', verb: 'Show this review on the product page again?' },
  hide: { label: 'Hide', icon: 'eyeOff', done: 'hidden', tone: 'danger', verb: 'Take this review off the product page? You can restore it later.' },
  reject: { label: 'Reject', icon: 'close', done: 'rejected', tone: 'danger', verb: 'Reject this review? It will not be shown to customers.' },
};

/** The moderation actions that make sense from a review's current status. */
function actionsFor(review) {
  if (review.deletedAt) return [];
  if (review.status === 'HIDDEN') return ['restore', 'reject'];
  if (review.status === 'PUBLISHED') return ['hide', 'reject'];
  if (review.status === 'REJECTED') return ['approve'];
  return ['approve', 'reject'];
}

const oneOf = (value, allowed) => (allowed.includes(value) ? value : undefined);

function OriginBadge({ review }) {
  if (review.origin === 'IMPORTED') return <Badge tone="info">Imported</Badge>;
  if (review.origin === 'ADMIN_ENTERED') return <Badge tone="info">Shop-entered</Badge>;
  return review.verifiedPurchase ? <Badge tone="success">Verified purchase</Badge> : <Badge>Unverified customer</Badge>;
}

/** The review text, three lines at a time, with a toggle when it is longer. */
function ReviewText({ text }) {
  const [open, setOpen] = useState(false);
  const isLong = text.length > 180 || text.split('\n').length > 3;
  return (
    <div>
      <p className={cn('whitespace-pre-wrap break-words text-sm text-fg', !open && 'line-clamp-3')}>{text}</p>
      {isLong ? (
        <button type="button" onClick={() => setOpen(!open)} className="mt-0.5 text-xs font-semibold text-primary hover:underline">
          {open ? 'Show less' : 'Read more'}
        </button>
      ) : null}
    </div>
  );
}

function buildColumns(onModerate) {
  return [
    {
      key: 'review',
      header: 'Review',
      cell: (review) => (
        <div className="max-w-md space-y-1 text-left font-normal">
          <Link href={`/products/${review.productId}/edit`} title={review.productName} className="block truncate text-xs font-semibold text-primary hover:underline">
            {review.productName}
          </Link>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <StarRating value={review.rating} />
            <span className="text-xs text-muted">by {review.reviewerName}</span>
          </div>
          <p className="break-words font-semibold text-fg">{review.title}</p>
          <ReviewText text={review.content} />
          {review.moderationNote ? (
            <p className="flex items-start gap-1.5 rounded-md bg-bg px-2 py-1 text-xs text-muted">
              <Icon name="info" className="mt-0.5 h-3.5 w-3.5" />
              <span className="break-words">Note to reviewer: {review.moderationNote}</span>
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'origin',
      header: 'Source',
      cell: (review) => (
        <div className="flex flex-col items-end gap-1 md:items-start">
          <OriginBadge review={review} />
          {review.sourceLabel ? <p className="max-w-44 break-words text-xs text-muted">{review.sourceLabel}</p> : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (review) => (
        <div className="flex flex-col items-end gap-1 md:items-start">
          {review.deletedAt ? <Badge>Deleted by author</Badge> : <Badge tone={STATUS_TONE[review.status]}>{STATUS_LABEL[review.status]}</Badge>}
          {review.moderatedAt ? <p className="whitespace-nowrap text-xs text-muted">Moderated {formatDate(review.moderatedAt)}</p> : null}
        </div>
      ),
    },
    {
      key: 'created',
      header: 'Submitted',
      className: 'hidden xl:table-cell',
      cell: (review) => <span className="whitespace-nowrap text-xs text-muted">{formatDateTime(review.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      cell: (review) => {
        const actions = actionsFor(review);
        if (actions.length === 0) return <span className="text-xs text-muted">No actions</span>;
        return (
          <div className="flex flex-wrap justify-end gap-1.5 md:flex-nowrap">
            {actions.map((action) => (
              <Button
                key={action}
                size="sm"
                variant={action === 'approve' || action === 'restore' ? 'primary' : 'secondary'}
                className={ACTIONS[action].tone === 'danger' ? '!text-danger' : undefined}
                onClick={() => onModerate({ review, action })}>
                <Icon name={ACTIONS[action].icon} className="h-3.5 w-3.5" />
                {ACTIONS[action].label}
              </Button>
            ))}
          </div>
        );
      },
    },
  ];
}

/** Each status's count, from one-row list requests: the server has no summary for reviews. */
async function fetchStatusCounts() {
  const counts = await Promise.all(
    ['', ...STATUSES].map((status) => fetchReviews({ status, deleted: 'false', page: 1, limit: 1 }).then((data) => data.pagination.total))
  );
  return Object.fromEntries(['all', ...STATUSES].map((key, index) => [key, counts[index]]));
}

export function ReviewsPage() {
  const url = useUrlParams();
  const toast = useToast();
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [clearingSearch, setClearingSearch] = useState(false);
  const [adding, setAdding] = useState(false);
  const [moderation, setModeration] = useState(null);

  const deleted = oneOf(url.get('deleted'), ['true', 'all']) ?? 'false';
  const filters = {
    page: url.page,
    limit: toPageSize(url.get('limit')),
    search: url.get('search') || undefined,
    status: oneOf(url.get('status'), STATUSES),
    origin: oneOf(url.get('origin'), ['CUSTOMER', 'ADMIN_ENTERED', 'IMPORTED']),
    verified: oneOf(url.get('verified'), ['true', 'false']),
    deleted: deleted === 'all' ? undefined : deleted,
  };
  // The URL changes a moment after a clear, so the box is emptied once the URL search is gone.
  if (clearingSearch && !filters.search) {
    setClearingSearch(false);
    setSearchResetKey((key) => key + 1);
  }
  const query = useApiQuery(`reviews:${JSON.stringify(filters)}`, () => fetchReviews(filters));
  const counts = useApiQuery('reviews-counts', fetchStatusCounts);
  const stats = counts.status === 'success' ? counts.data : null;

  const reloadAll = () => {
    query.reload();
    counts.reload();
  };

  const label = (options, value) => options.find((option) => option.value === value)?.label;
  const chips = [
    filters.search && { label: `Search: ${filters.search}`, clear: () => { setClearingSearch(true); url.set({ search: '' }); } },
    filters.status && { label: STATUS_LABEL[filters.status], clear: () => url.set({ status: '' }) },
    filters.origin && { label: label(ORIGIN_OPTIONS, filters.origin), clear: () => url.set({ origin: '' }) },
    filters.verified && { label: label(VERIFIED_OPTIONS, filters.verified), clear: () => url.set({ verified: '' }) },
    deleted !== 'false' && { label: label(DELETED_OPTIONS, deleted), clear: () => url.set({ deleted: '' }) },
  ].filter(Boolean);
  const clearAll = () => {
    setClearingSearch(true);
    url.set({ search: '', status: '', origin: '', verified: '', deleted: '' });
  };

  const statusCard = (status, icon, tone, className = 'sm:col-span-2 xl:col-span-1') => (
    <StatCard
      className={className}
      label={status === 'PENDING' ? 'To approve' : STATUS_LABEL[status]}
      icon={icon}
      tone={tone}
      value={stats?.[status]}
      loading={!stats}
      active={filters.status === status}
      onClick={() => url.set({ status })}
    />
  );

  const action = moderation ? ACTIONS[moderation.action] : null;

  return (
    <>
      <PageHeader
        title="Reviews"
        description="Approve what customers write, and keep shop-entered or imported reviews clearly labelled."
        actions={
          <>
            <Link href="/settings" className={buttonClass()}>
              <Icon name="settings" className="h-4 w-4" /> Review settings
            </Link>
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Icon name="plus" className="h-4 w-4" /> Add review
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-6 xl:grid-cols-5">
        <StatCard className="col-span-2 sm:col-span-3 xl:col-span-1" label="All reviews" icon="star" value={stats?.all} loading={!stats} active={!filters.status} onClick={() => url.set({ status: '' })} />
        {statusCard('PENDING', 'bell', 'warning', 'sm:col-span-3 xl:col-span-1')}
        {statusCard('PUBLISHED', 'check', 'success')}
        {statusCard('HIDDEN', 'eyeOff', 'neutral')}
        {statusCard('REJECTED', 'close', 'neutral')}
      </div>

      <div className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div className="sm:col-span-2 xl:col-span-1">
            <span aria-hidden="true" className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted">Search</span>
            <SearchInput
              key={searchResetKey}
              label="Search reviews"
              placeholder="Product, reviewer or text"
              defaultValue={filters.search ?? ''}
              onSearch={(search) => url.set({ search }, { replace: true })}
              className="!max-w-none"
            />
          </div>
          <Dropdown label="Status" value={filters.status ?? ''} onChange={(status) => url.set({ status })}
            options={[{ value: '', label: 'All statuses' }, ...STATUSES.map((value) => ({ value, label: STATUS_LABEL[value] }))]} />
          <Dropdown label="Origin" value={filters.origin ?? ''} options={ORIGIN_OPTIONS} onChange={(origin) => url.set({ origin })} />
          <Dropdown label="Purchase" value={filters.verified ?? ''} options={VERIFIED_OPTIONS} onChange={(verified) => url.set({ verified })} />
          <Dropdown label="Deleted" value={deleted} options={DELETED_OPTIONS} onChange={(value) => url.set({ deleted: value === 'false' ? '' : value })} />
        </div>
        {chips.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span className="text-xs text-muted">Showing:</span>
            {chips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.clear}
                aria-label={`Remove filter ${chip.label}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/15">
                {chip.label}
                <Icon name="close" className="h-3 w-3" />
              </button>
            ))}
            <Button variant="ghost" onClick={clearAll}>Clear all</Button>
          </div>
        ) : null}
      </div>

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon="star"
              title={chips.length > 0 ? 'No reviews match' : 'No reviews yet'}
              message={chips.length > 0 ? 'Try a different search or filter.' : 'Customer reviews appear here once they are written. You can also add one the shop has permission to publish.'}
              action={chips.length > 0 ? <Button onClick={clearAll}>Clear filters</Button> : <Button variant="primary" onClick={() => setAdding(true)}>Add review</Button>}
            />
          ) : null
        }>
        {(data) => (
          <DataTable
            caption="Product reviews"
            columns={buildColumns(setModeration)}
            rows={data.items}
            getKey={(review) => review.id}
            rowClassName={(review) => (review.deletedAt ? 'opacity-70' : undefined)}
            footer={
              <Pagination
                className=""
                pagination={data.pagination}
                onPageChange={(page) => url.set({ page })}
                onLimitChange={(limit) => url.set({ limit })}
              />
            }
          />
        )}
      </QueryView>

      <ConfirmDialog
        open={Boolean(moderation)}
        onClose={() => setModeration(null)}
        title={action ? `${action.label} review` : ''}
        tone={action?.tone}
        confirmLabel={action?.label ?? ''}
        noteLabel="Note to the reviewer (optional)"
        onConfirm={async (note) => {
          await moderateReview(moderation.review.id, moderation.action, note || undefined);
          toast.success(`Review ${action.done}.`);
          reloadAll();
        }}>
        {moderation ? (
          <>
            <p>{action.verb}</p>
            <p className="rounded-lg bg-bg px-3 py-2 text-muted">
              <span className="font-semibold text-fg">{moderation.review.title}</span> on{' '}
              <Link href={`/products/${moderation.review.productId}/edit`} className="font-medium text-primary hover:underline">{moderation.review.productName}</Link>
            </p>
          </>
        ) : null}
      </ConfirmDialog>

      <ManualReviewDialog
        open={adding}
        onClose={() => setAdding(false)}
        onSaved={() => {
          setAdding(false);
          reloadAll();
        }}
      />
    </>
  );
}
