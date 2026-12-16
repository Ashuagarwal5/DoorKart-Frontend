import { cn } from '@/utils/cn';

/**
 * Available units with a bar showing how far they are above the low-stock level. The bar is
 * full at three times that level; the words beside it carry the meaning for screen readers.
 */
export function StockMeter({ product }) {
  const { availableQuantity: available, lowStockThreshold: threshold, isLowStock } = product;
  const filled = Math.min(100, Math.max(0, (available / Math.max(threshold * 3, 1)) * 100));
  return (
    <div className="inline-flex w-32 flex-col gap-1 text-right md:text-left">
      <span className="text-sm">
        <span className="font-semibold tabular-nums text-fg">{available}</span>
        <span className="text-xs text-muted"> · alert at {threshold}</span>
      </span>
      <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-line">
        <span className={cn('block h-full rounded-full', available <= 0 ? 'bg-danger' : isLowStock ? 'bg-warning' : 'bg-success')} style={{ width: `${filled}%` }} />
      </span>
    </div>
  );
}
