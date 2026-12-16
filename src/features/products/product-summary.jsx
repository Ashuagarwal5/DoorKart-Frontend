'use client';

import Link from 'next/link';

import { ProductThumb } from '@/components/products/product-thumb';
import { ActiveBadge } from '@/components/ui/status-badge';
import { useNow } from '@/hooks/use-now';
import { formatRemaining } from '@/utils/sale';
import { formatDate } from '@/utils/date';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/money';

function Tile({ label, children, hint, tone }) {
  return (
    <div className="rounded-xl border border-line bg-bg px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cn('mt-1 text-lg font-semibold tabular-nums text-fg', tone)}>{children}</dd>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

/** What customers see right now: the saved product, not the unsaved changes in the form below. */
export function ProductSummary({ product }) {
  const image = product.images?.find((media) => media.mediaType === 'IMAGE');
  const isCombo = product.kind === 'COMBO';
  const available = product.availableQuantity ?? 0;
  const stockTone = available <= 0 ? 'text-danger' : product.isLowStock ? 'text-warning' : 'text-success';
  const saleActive = product.saleStatus === 'ACTIVE';
  const saleScheduled = product.saleStatus === 'SCHEDULED';
  const now = useNow(saleActive || saleScheduled);
  const price = saleActive ? product.salePricePaise : product.sellingPricePaise;
  const packCount = (product.variants ?? []).filter((pack) => pack.isActive).length;
  return (
    <section aria-label="Saved product" className="rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <ProductThumb url={image?.url} alt="" className="h-16 w-16 rounded-xl border border-line" />
        <div className="min-w-0 flex-1 basis-60">
          <p className="line-clamp-2 break-words text-lg font-semibold text-fg">{product.name}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
            <ActiveBadge isActive={product.isActive} />
            <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-[11px]">{product.sku}</span>
            <span>{isCombo ? 'Combo pack' : 'Single product'}</span>
            {product.createdAt ? <span>· Added {formatDate(product.createdAt)}</span> : null}
          </p>
        </div>
        {isCombo ? null : (
          <Link href={`/inventory?search=${encodeURIComponent(product.sku)}`} className="inline-flex min-h-10 items-center rounded-lg border border-line px-4 text-sm font-semibold text-primary hover:bg-primary-soft">
            Adjust stock
          </Link>
        )}
      </div>
      {saleActive || saleScheduled ? (
        <div className={cn('mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-4 py-2.5 text-sm', saleActive ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning')}>
          <span className="font-semibold">{saleActive ? 'Sale running' : 'Sale scheduled'}</span>
          <span className="tabular-nums">
            {saleActive ? `Ends in ${formatRemaining(new Date(product.saleEndsAt) - now)}` : `Starts in ${formatRemaining(new Date(product.saleStartsAt) - now)}`}
          </span>
          <span>{formatCurrency(product.salePricePaise)} instead of {formatCurrency(product.sellingPricePaise)}</span>
          <a href="#sale-section" className="ml-auto font-semibold underline underline-offset-2">Edit sale</a>
        </div>
      ) : null}
      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label={saleActive ? 'Sale price' : 'Selling price'} tone={saleActive ? 'text-danger' : undefined} hint={saleActive ? `Normally ${formatCurrency(product.sellingPricePaise)} · MRP ${formatCurrency(product.mrpPaise)}` : product.mrpPaise > product.sellingPricePaise ? `MRP ${formatCurrency(product.mrpPaise)}` : undefined}>{formatCurrency(price)}</Tile>
        {isCombo ? <Tile label="Stock" hint="Follows the products inside">Shared</Tile> : (
          <Tile label="Free to sell" tone={stockTone} hint={`${product.stockQuantity} on hand · ${product.reservedQuantity} held · alert at ${product.lowStockThreshold}`}>{available}</Tile>
        )}
        <Tile label="Photos" hint="Change them in part 2">{product.images?.length ?? 0}</Tile>
        {isCombo ? <Tile label="Products inside">{product.comboComponents?.length ?? '—'}</Tile> : <Tile label="Quantity packs" hint="Set below the form">{packCount}</Tile>}
      </dl>
    </section>
  );
}
