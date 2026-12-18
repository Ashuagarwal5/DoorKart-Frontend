import Link from 'next/link';

import { DashboardCard } from '@/features/dashboard/dashboard-card';
import { formatCurrency } from '@/utils/money';

const plural = (count, word) => `${count} ${count === 1 ? word : `${word}s`}`;

/** A ranked list with one bar per row, longest first. The figure is written out beside each. */
function RankedList({ rows: all, empty, hrefFor }) {
  // The dashboard shows the top three; the Insights page has the full lists.
  const rows = all.slice(0, 3);
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  const most = Math.max(1, ...rows.map((row) => row.salesPaise));
  return (
    <ol className="space-y-3.5">
      {rows.map((row) => (
        <li key={row.id}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <Link href={hrefFor(row)} className="truncate font-semibold text-fg hover:text-primary hover:underline">{row.name}</Link>
            <span className="shrink-0 font-semibold tabular-nums text-fg">{formatCurrency(row.salesPaise)}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-3">
            <span aria-hidden="true" className="h-1.5 flex-1">
              <span style={{ width: `${(row.salesPaise / most) * 100}%` }} className="block h-full rounded-full bg-primary" />
            </span>
            <span className="shrink-0 text-xs tabular-nums text-muted">{plural(row.orders, 'order')}</span>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Lost({ label, value }) {
  return (
    <div className="rounded-lg bg-bg px-3 py-2">
      <dt className="truncate text-xs text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums text-fg">{value}</dd>
    </div>
  );
}

/** How many orders did not turn into a sale, and whose decision that was. */
function LostOrders({ insights }) {
  const { cancellations, placed } = insights;
  const lost = cancellations.total + cancellations.failed;
  const share = placed > 0 ? Math.round((lost / placed) * 100) : 0;
  return (
    <DashboardCard title="Lost orders" subtitle="Last 30 days" action={<Link href="/orders?status=CANCELLED" className="text-sm font-semibold text-primary hover:underline">Cancelled</Link>}>
      <p className="text-3xl font-semibold tracking-tight text-fg">{share}%</p>
      <p className="mb-2 text-sm text-muted">{lost} of {plural(placed, 'order')} did not go through</p>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <Lost label="Cancelled by customer" value={cancellations.byCustomer} />
        <Lost label="Cancelled by admin" value={cancellations.byShop} />
        <Lost label="Rejected" value={cancellations.rejected} />
        {cancellations.expired > 0 ? <Lost label="Cancelled automatically" value={cancellations.expired} /> : null}
        <Lost label="Delivery failed" value={cancellations.failed} />
      </dl>
    </DashboardCard>
  );
}

function ViewAll({ href }) {
  return <Link href={href} className="text-sm font-semibold text-primary hover:underline">View all</Link>;
}

export function DashboardInsights({ insights }) {
  return (
    <section aria-label="Last 30 days" className="grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-4">
      <DashboardCard title="Sales by category" subtitle="Last 30 days" action={<ViewAll href="/insights" />}>
        <RankedList rows={insights.categories} empty="No sales in the last 30 days." hrefFor={(row) => `/products?categoryId=${row.id}`} />
      </DashboardCard>
      <DashboardCard title="Sales by area" subtitle="Last 30 days" action={<ViewAll href="/insights?view=places" />}>
        <RankedList rows={insights.areas} empty="No sales in the last 30 days." hrefFor={(row) => `/orders?area=${encodeURIComponent(row.name)}`} />
      </DashboardCard>
      <DashboardCard title="Best customers" subtitle="Last 30 days" action={<ViewAll href="/insights?view=customers" />}>
        <RankedList rows={insights.customers} empty="No sales in the last 30 days." hrefFor={(row) => `/customers/${row.id}`} />
      </DashboardCard>
      <LostOrders insights={insights} />
    </section>
  );
}
