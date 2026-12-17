'use client';

import { Badge } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icons';
import { CardsSkeleton, EmptyState, QueryView } from '@/components/ui/states';
import { Tooltip } from '@/components/ui/tooltip';
import { useAdmin } from '@/features/auth/auth-context';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchRiderToday } from '@/services/api/riders-api';
import { cn } from '@/utils/cn';
import { formatDate } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

const STATUS_TEXT = { PLACED: 'New', CONFIRMED: 'Confirmed', PACKED: 'Packed', OUT_FOR_DELIVERY: 'Out for delivery' };
const STATUS_TONE = { PLACED: 'warning', CONFIRMED: 'info', PACKED: 'info', OUT_FOR_DELIVERY: 'success' };

const addressLine = (place) =>
  [place.addressLine1, place.addressLine2, place.landmark ? `near ${place.landmark}` : null, place.area, `${place.city} - ${place.pincode}`].filter(Boolean).join(', ');
const mapsHref = (place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${place.addressLine1}, ${place.area}, ${place.city} ${place.pincode}`)}`;

/**
 * A rider's own work, made for a phone: each delivery and pickup with who, where, what and how much. Only their
 * own tasks ever reach this page (the server scopes the list to the signed-in rider).
 */
export function MyDayPage() {
  const admin = useAdmin();
  const query = useApiQuery('rider-today', fetchRiderToday);
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-fg">My day</h1>
          <p className="text-sm text-muted">Hi {admin.name.split(' ')[0]}. These are the deliveries and pickups the shop gave you.</p>
        </div>
        <Tooltip label="Refresh">
          <button type="button" aria-label="Refresh my day" onClick={query.reload} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:bg-bg hover:text-fg">
            <Icon name="refresh" className={cn('h-4 w-4', query.isRefreshing && 'animate-spin')} />
          </button>
        </Tooltip>
      </div>
      <QueryView query={query} skeleton={<CardsSkeleton count={3} />}>
        {(data) => <DayBody data={data} />}
      </QueryView>
    </div>
  );
}

function DayBody({ data }) {
  const toCollect = data.deliveries.reduce((sum, row) => sum + row.amountDuePaise, 0);
  const toHandBack = data.pickups.reduce((sum, row) => sum + row.refundAtDoorPaise, 0);
  if (data.deliveries.length === 0 && data.pickups.length === 0) {
    return <EmptyState icon="delivery" title="Nothing for you right now" message="When the shop gives you a delivery or a pickup, it appears here. Tap the refresh button to check again." />;
  }
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Figure label="Deliveries" value={data.deliveries.length} />
        <Figure label="Pickups" value={data.pickups.length} />
        <Figure label="Cash to collect" value={formatCurrency(toCollect)} tone="text-primary" />
        <Figure label="Cash to hand back" value={formatCurrency(toHandBack)} tone={toHandBack > 0 ? 'text-warning' : 'text-fg'} />
      </dl>
      <p className="flex items-start gap-2 rounded-xl bg-bg px-3 py-2 text-xs text-muted">
        <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        For now, tell the shop when a delivery or pickup is done; they record it. Recording it yourself from this page comes in the next update.
      </p>

      {data.deliveries.length > 0 ? (
        <section aria-labelledby="deliveries-title" className="space-y-2">
          <h2 id="deliveries-title" className="text-sm font-semibold text-fg">Deliveries ({data.deliveries.length})</h2>
          {data.deliveries.map((row) => (
            <article key={row.id} className="rounded-2xl border border-line bg-surface p-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-sm font-semibold text-primary">{row.orderNumber}</p>
                <Badge tone={STATUS_TONE[row.orderStatus]}>{STATUS_TEXT[row.orderStatus]}</Badge>
              </div>
              <Place place={row} name={row.customerName} phone={row.customerPhone} />
              <ul className="mt-2 space-y-0.5 text-sm text-fg">
                {row.items.map((item) => (
                  <li key={`${item.productName}-${item.packLabel ?? ''}`}>
                    {item.productName}{item.packLabel ? <span className="text-muted"> · {item.packLabel}</span> : null} <span className="text-muted">× {item.quantity}</span>
                  </li>
                ))}
              </ul>
              <p className={cn('mt-3 rounded-xl px-3 py-2 text-sm font-semibold', row.amountDuePaise > 0 ? 'bg-primary-soft text-primary' : 'bg-success-soft text-success')}>
                {row.amountDuePaise > 0
                  ? `Collect ${formatCurrency(row.amountDuePaise)}${row.amountDuePaise < row.totalPaise ? ` (of ${formatCurrency(row.totalPaise)}, part already paid)` : ''}`
                  : 'Already paid in full. Collect nothing.'}
              </p>
            </article>
          ))}
        </section>
      ) : null}

      {data.pickups.length > 0 ? (
        <section aria-labelledby="pickups-title" className="space-y-2">
          <h2 id="pickups-title" className="text-sm font-semibold text-fg">Pickups ({data.pickups.length})</h2>
          {data.pickups.map((row) => (
            <article key={row.id} className="rounded-2xl border border-line bg-surface p-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-fg">
                  Return <span className="font-mono text-primary">{row.reference}</span>
                  <span className="text-muted"> · order {row.order.orderNumber}</span>
                </p>
                <Badge tone="info">{row.pickupScheduledFor ? `${formatDate(row.pickupScheduledFor)}${row.pickupSlot ? `, ${row.pickupSlot}` : ''}` : 'No day set'}</Badge>
              </div>
              <Place place={row.order} name={row.order.customerName} phone={row.order.customerPhone} />
              <ul className="mt-2 space-y-0.5 text-sm text-fg">
                {row.items.map((item) => (
                  <li key={`${item.productName}-${item.packLabel ?? ''}`}>
                    Collect {item.productName}{item.packLabel ? <span className="text-muted"> · {item.packLabel}</span> : null} <span className="text-muted">× {item.quantity}</span>
                  </li>
                ))}
              </ul>
              {row.refundAtDoorPaise > 0 ? (
                <p className="mt-3 rounded-xl bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">
                  Hand back {formatCurrency(row.refundAtDoorPaise)} in cash after checking the goods.
                </p>
              ) : null}
            </article>
          ))}
        </section>
      ) : null}
    </div>
  );
}

function Figure({ label, value, tone = 'text-fg' }) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2 ring-1 ring-line">
      <dt className="text-[11px] font-medium text-muted">{label}</dt>
      <dd className={cn('text-lg font-bold tabular-nums', tone)}>{value}</dd>
    </div>
  );
}

/** Who and where, with big buttons to call and to open the map. */
function Place({ place, name, phone }) {
  return (
    <div className="mt-2">
      <p className="text-sm font-medium text-fg">{name}</p>
      <p className="text-xs text-muted">{addressLine(place)}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <a href={`tel:${phone}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium text-fg hover:bg-bg">
          <Icon name="call" className="h-4 w-4 text-primary" /> Call {phone}
        </a>
        <a href={mapsHref(place)} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium text-fg hover:bg-bg">
          <Icon name="location" className="h-4 w-4 text-primary" /> Open in Maps
        </a>
      </div>
    </div>
  );
}
