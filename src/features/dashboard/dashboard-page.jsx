'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { CardsSkeleton, EmptyState, QueryView, Skeleton, TableSkeleton } from '@/components/ui/states';
import { OrderStatusBadge } from '@/components/ui/status-badge';
import { useAdmin } from '@/features/auth/auth-context';
import { DashboardCard } from '@/features/dashboard/dashboard-card';
import { DashboardInsights } from '@/features/dashboard/dashboard-insights';
import { PERIODS, periodFigure } from '@/features/dashboard/dashboard-math';
import { KpiCard } from '@/features/dashboard/kpi-card';
import { SalesChart } from '@/features/dashboard/sales-chart';
import { StockMeter } from '@/features/inventory/stock-meter';
import { statusLabel } from '@/features/orders/order-timeline';
import { OrderPaymentBadge } from '@/features/returns/replacement-badge';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchDashboard } from '@/services/api/admin-api';
import { cn } from '@/utils/cn';
import { formatDateTime, SHOP_TIME_ZONE } from '@/utils/date';
import { formatCurrency } from '@/utils/money';

const AUTO_REFRESH_MS = 60_000;

const RECENT_COLUMNS = [
  {
    key: 'order',
    header: 'Order',
    cell: (order) => (
      <Link href={`/orders/${order.id}`} className="whitespace-nowrap font-mono text-xs font-medium text-primary hover:underline">
        {order.orderNumber}
      </Link>
    ),
  },
  { key: 'customer', header: 'Customer', cell: (order) => <span className="font-semibold text-fg">{order.customerName}</span> },
  { key: 'total', header: 'Total', align: 'right', cell: (order) => <span className="font-semibold text-fg">{formatCurrency(order.grandTotalPaise)}</span> },
  { key: 'status', header: 'Status', cell: (order) => <OrderStatusBadge status={order.orderStatus} label={statusLabel(order)} /> },
  { key: 'payment', header: 'Payment', cell: (order) => <OrderPaymentBadge order={order} /> },
  { key: 'placed', header: 'Placed', cell: (order) => formatDateTime(order.createdAt) },
  { key: 'actions', header: 'Actions', align: 'right', cell: order => <Link href={`/orders/${order.id}`}>View</Link> },
];

const clockFormat = new Intl.DateTimeFormat('en-IN', { timeZone: SHOP_TIME_ZONE, hour: 'numeric', minute: '2-digit' });
const todayFormat = new Intl.DateTimeFormat('en-IN', { timeZone: SHOP_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long' });
const hourFormat = new Intl.DateTimeFormat('en-IN', { timeZone: SHOP_TIME_ZONE, hour: '2-digit', hourCycle: 'h23' });

function greeting(now) {
  const hour = Number.parseInt(hourFormat.format(now), 10);
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export function DashboardPage() {
  const query = useApiQuery('dashboard', fetchDashboard);
  const reload = query.reload;
  const admin = useAdmin();
  const now = new Date();

  // New orders arrive while this page is open, so it refreshes itself once a minute (only
  // while the tab is visible). The numbers stay on screen during a refresh.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        reload();
      }
    }, AUTO_REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);

  return (
    <>
      <PageHeader
        title={`${greeting(now)}, ${admin.name.split(' ')[0]}`}
        description={`${todayFormat.format(now)}${query.data?.generatedAt ? ` · Updated ${clockFormat.format(new Date(query.data.generatedAt))}` : ''}`}
        actions={
          <>
            <Button onClick={query.reload} loading={query.isRefreshing}>
              Refresh
            </Button>
            <Link href="/products/new" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover">
              <Icon name="plus" className="h-4 w-4" />
              Add product
            </Link>
          </>
        }
      />
      <QueryView query={query} skeleton={<DashboardSkeleton />}>
        {(data) => <DashboardContent data={data} />}
      </QueryView>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <CardsSkeleton count={4} />
      <div aria-hidden="true" className="grid gap-5 xl:grid-cols-3">
        <Skeleton className="h-96 rounded-2xl xl:col-span-2" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
      <TableSkeleton />
    </div>
  );
}

const plural = (count, one, many) => (count === 1 ? one : many);

/** What needs doing right now, in the order a shop day goes. Items with nothing to do are left out. */
function attentionItems(data) {
  const placed = data.ordersByStatus.PLACED;
  // A replacement without stock, or whose faulty item is not checked yet, cannot be packed.
  const toPack = data.ordersByStatus.CONFIRMED - (data.replacementsNotReady ?? 0);
  const toSend = data.ordersByStatus.PACKED;
  const out = data.outForDeliveryOrders;
  const unpaid = data.deliveredUnpaidOrders;
  const low = data.lowStockCount;
  const returns = data.openReturns ?? 0;
  const pickups = data.returnPickupsDue ?? 0;
  const refused = data.goodsNeedChecking ?? 0;
  const waitingStock = data.replacementsAwaitingStock ?? 0;
  const stockReady = data.replacementsStockReady ?? 0;

  const items = [
    {
      key: 'new',
      icon: 'bell',
      count: placed,
      label: plural(placed, 'New order to confirm', 'New orders to confirm'),
      hint: 'Customers are waiting for a reply',
      href: '/orders?status=PLACED',
      tone: 'accent',
    },
    {
      key: 'pack',
      icon: 'products',
      count: toPack,
      label: plural(toPack, 'Order to pack', 'Orders to pack'),
      hint: 'Confirmed, not packed yet',
      href: '/orders?status=CONFIRMED',
      tone: 'primary',
    },
    {
      key: 'send',
      icon: 'rocket',
      count: toSend,
      label: plural(toSend, 'Order ready to send', 'Orders ready to send'),
      hint: 'Packed, waiting for delivery',
      href: '/orders?status=PACKED',
      tone: 'primary',
    },
    {
      key: 'out',
      icon: 'delivery',
      count: out,
      label: plural(out, 'Order out for delivery', 'Orders out for delivery'),
      hint: 'Mark delivered and collect the cash',
      href: '/orders?status=OUT_FOR_DELIVERY',
      tone: 'primary',
    },
    {
      key: 'cash',
      icon: 'returns',
      count: unpaid,
      label: plural(unpaid, 'Delivered order unpaid', 'Delivered orders unpaid'),
      hint: `${formatCurrency(data.cashPendingPaise)} still to collect`,
      href: '/orders?status=DELIVERED&paymentStatus=PENDING',
      tone: 'warning',
    },
    {
      key: 'returns',
      icon: 'returns',
      count: returns,
      label: plural(returns, 'Return, refund or replacement to handle', 'Returns, refunds and replacements to handle'),
      hint: data.refundsAwaitingPayoutPaise > 0 ? `${formatCurrency(data.refundsAwaitingPayoutPaise)} approved, still to hand back` : 'Review and decide',
      href: '/returns?status=REQUESTED',
      tone: 'warning',
    },
    {
      key: 'pickups',
      icon: 'delivery',
      count: pickups,
      label: plural(pickups, 'Return pickup due today', 'Return pickups due today'),
      hint: 'Collect the goods, or mark the pickup missed',
      href: '/returns?status=APPROVED&goods=PICKUP_SCHEDULED',
      tone: 'warning',
    },
    {
      key: 'replacements',
      icon: 'inventory',
      count: waitingStock,
      label: plural(waitingStock, 'Replacement waiting for stock', 'Replacements waiting for stock'),
      hint: stockReady > 0 ? `Stock has arrived for ${stockReady}: keep it aside` : 'Get the item in, or offer a refund',
      href: '/returns?awaitingStock=true',
      tone: 'warning',
    },
    {
      key: 'refused',
      icon: 'products',
      count: refused,
      label: plural(refused, 'Refused order to check', 'Refused orders to check'),
      hint: 'Open-box goods that came back',
      href: '/orders?goodsNeedChecking=true',
      tone: 'warning',
    },
    {
      key: 'flagged',
      icon: 'alert',
      count: data.insights?.riskyOpenOrders ?? 0,
      label: plural(data.insights?.riskyOpenOrders, 'Open order from a flagged customer', 'Open orders from flagged customers'),
      hint: 'Check before you send it out',
      href: '/customers?flag=flagged',
      tone: 'warning',
    },
    {
      key: 'stock',
      icon: 'alert',
      count: low,
      label: plural(low, 'Product low on stock', 'Products low on stock'),
      hint: data.insights?.outOfStockCount > 0 ? `${data.insights.outOfStockCount} already sold out` : 'Restock before it sells out',
      href: '/inventory?lowStock=true',
      tone: 'warning',
    },
  ];
  return items.filter((item) => item.count > 0);
}

const ATTENTION_TONE = {
  accent: 'bg-accent/10 text-accent',
  warning: 'bg-warning-soft text-warning',
  primary: 'bg-primary-soft text-primary',
};

function CardLink({ href, children }) {
  return (
    <Link href={href} className="text-sm font-semibold text-primary hover:underline">
      {children}
    </Link>
  );
}

function AttentionPanel({ data }) {
  const items = attentionItems(data);

  return (
    <DashboardCard title="Needs your attention" subtitle="What to do next">
      {items.length === 0 ? (
        <div className="m-auto py-6 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success">
            <Icon name="check" />
          </span>
          <p className="font-semibold text-fg">You are all caught up</p>
          <p className="text-sm text-muted">New orders will appear here.</p>
        </div>
      ) : (
        <ul className="-my-1 space-y-1">
          {items.map((item) => (
            <li key={item.key}>
              <Link href={item.href} className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-bg">
                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', ATTENTION_TONE[item.tone])}>
                  <Icon name={item.icon} className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-fg group-hover:text-primary">{item.label}</span>
                  <span className="block truncate text-xs text-muted">{item.hint}</span>
                </span>
                <span className="min-w-8 rounded-full bg-bg px-2 py-0.5 text-center text-sm font-semibold tabular-nums text-fg group-hover:bg-surface">{item.count}</span>
                <Icon name="chevronRight" className="h-4 w-4 shrink-0 text-muted group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}

const PIPELINE = [
  { status: 'PLACED', label: 'Placed', icon: 'bell' },
  { status: 'CONFIRMED', label: 'Confirmed', icon: 'check' },
  { status: 'PACKED', label: 'Packed', icon: 'products' },
  { status: 'OUT_FOR_DELIVERY', label: 'Out for delivery', icon: 'delivery' },
  { status: 'DELIVERY_FAILED', label: 'Delivery failed', icon: 'alert' },
];

/** Where the open orders are right now, left to right as a shop day goes. */
function Pipeline({ counts }) {
  return (
    <DashboardCard title="Order pipeline" subtitle="Open orders by stage" action={<CardLink href="/orders">All orders</CardLink>}>
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {PIPELINE.map((stage) => {
          const count = counts[stage.status];
          const failed = stage.status === 'DELIVERY_FAILED';
          const tone = count === 0 ? 'bg-bg text-muted' : failed ? 'bg-danger-soft text-danger' : 'bg-primary text-on-primary';
          return (
            <li key={stage.status}>
              <Link href={`/orders?status=${stage.status}`} className="flex h-full items-center gap-3 rounded-xl border border-line/80 p-3 transition hover:border-primary hover:shadow-md">
                <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full', tone)}>
                  <Icon name={stage.icon} className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xl font-semibold leading-tight tabular-nums text-fg">{count}</span>
                  <span className="block truncate text-xs text-muted">{stage.label}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </DashboardCard>
  );
}

function TopProducts({ products }) {
  const most = Math.max(1, ...products.map((product) => product.quantity));
  return (
    <DashboardCard title="Top selling" subtitle="Last 30 days" action={<CardLink href="/products">Products</CardLink>}>
      {products.length === 0 ? (
        <p className="text-sm text-muted">Nothing has been ordered in the last 30 days.</p>
      ) : (
        <ol className="space-y-4">
          {products.map((product, index) => (
            <li key={product.productId} className="flex items-start gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{index + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <Link href={`/products/${product.productId}/edit`} className="truncate text-sm font-semibold text-fg hover:text-primary hover:underline">
                    {product.name}
                  </Link>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-fg">{formatCurrency(product.salesPaise)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <span aria-hidden="true" className="h-1.5 flex-1">
                    <span style={{ width: `${(product.quantity / most) * 100}%` }} className="block h-full rounded-full bg-primary" />
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">{product.quantity} sold</span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </DashboardCard>
  );
}

function CashSummary({ data }) {
  const collected = data.cashCollectedTodayPaise;
  const pending = data.cashPendingPaise;
  const share = collected + pending > 0 ? (collected / (collected + pending)) * 100 : 0;
  return (
    <DashboardCard title="Cash on delivery" subtitle="Collected and still owed" action={<CardLink href="/orders?status=DELIVERED&paymentStatus=PENDING">Unpaid orders</CardLink>}>
      <p className="text-3xl font-semibold tracking-tight text-fg">{formatCurrency(pending)}</p>
      <p className="text-sm text-muted">
        Still to collect from {data.deliveredUnpaidOrders} delivered {plural(data.deliveredUnpaidOrders, 'order', 'orders')}
      </p>
      <div aria-hidden="true" className="mt-auto flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-line">
        {share > 0 ? <span style={{ width: `${share}%` }} className="bg-success" /> : null}
        {pending > 0 ? <span className="flex-1 bg-accent" /> : null}
      </div>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-success" />
          <dt className="flex-1 text-muted">Collected today</dt>
          <dd className="font-semibold tabular-nums text-fg">{formatCurrency(collected)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-accent" />
          <dt className="flex-1 text-muted">Pending</dt>
          <dd className="font-semibold tabular-nums text-fg">{formatCurrency(pending)}</dd>
        </div>
        {data.cashWithRidersPaise === undefined ? null : (
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-warning" />
            <dt className="flex-1 text-muted">
              <Link href="/riders" className="hover:text-primary hover:underline">With riders, not handed in</Link>
            </dt>
            <dd className="font-semibold tabular-nums text-fg">{formatCurrency(data.cashWithRidersPaise)}</dd>
          </div>
        )}
      </dl>
    </DashboardCard>
  );
}

function DashboardContent({ data }) {
  const days = data.dailySales;
  const [periodValue, setPeriodValue] = useState('today');
  const period = PERIODS.find((entry) => entry.value === periodValue);
  const money = (key) => periodFigure(days, key, period, formatCurrency);
  const count = (key) => periodFigure(days, key, period);
  const revenue = money('revenuePaise');
  const orders = count('orders');
  const delivered = count('delivered');
  const collected = money('collectedPaise');
  const suffix = period.value === 'today' ? 'today' : `in ${period.label}`;

  return (
    <div className="space-y-5">
      <section aria-label="Headline figures">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">
            Average delivered order: <strong className="text-fg">{delivered.value > 0 ? formatCurrency(Math.round(revenue.value / delivered.value)) : '—'}</strong>
            {data.deliveredWithoutCodeToday > 0 ? <> · Delivered without a code today: <strong className="text-fg">{data.deliveredWithoutCodeToday}</strong></> : null}
            {data.deliveriesAssistedToday > 0 ? <> · Confirmed by phone today: <strong className="text-fg">{data.deliveriesAssistedToday}</strong></> : null}
          </p>
          <div role="group" aria-label="Period" className="flex rounded-lg border border-line bg-surface p-1">
            {PERIODS.map((entry) => (
              <button key={entry.value} type="button" aria-pressed={entry.value === periodValue} onClick={() => setPeriodValue(entry.value)} className={cn('min-h-8 rounded-md px-3 text-xs font-semibold', entry.value === periodValue ? 'bg-primary text-on-primary' : 'text-muted hover:text-fg')}>
                {entry.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard featured icon="rupee" label={`Revenue ${suffix}`} value={formatCurrency(revenue.value)} trend={revenue.trend} change={revenue.change} href="/orders?status=DELIVERED" />
          <KpiCard icon="orders" label={`Orders ${suffix}`} value={String(orders.value)} trend={orders.trend} change={orders.change} href="/orders" />
          <KpiCard tone="success" icon="delivery" label={`Delivered ${suffix}`} value={String(delivered.value)} trend={delivered.trend} change={delivered.change} href="/orders?status=DELIVERED" />
          <KpiCard tone="warning" icon="check" label={`Cash collected ${suffix}`} value={formatCurrency(collected.value)} trend={collected.trend} change={collected.change} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SalesChart days={days} className="min-w-0 xl:col-span-2" />
        <AttentionPanel data={data} />
      </div>

      <Pipeline counts={data.ordersByStatus} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <TopProducts products={data.topProducts} />
        <CashSummary data={data} />
        <DashboardCard
          subtitle="Restock soon"
          title="Low stock"
          action={
            <Link href="/inventory?lowStock=true" className="text-sm font-semibold text-primary hover:underline">
              View all
            </Link>
          }>
          {data.lowStockProducts.length === 0 ? (
            <p className="text-sm text-muted">Every active product has enough stock.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.lowStockProducts.map((product) => (
                <li key={product.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <Link href={`/inventory?search=${encodeURIComponent(product.sku)}`} className="line-clamp-2 break-words text-sm font-semibold text-fg hover:text-primary hover:underline">
                      {product.name}
                    </Link>
                    <span className="mt-1 inline-block rounded bg-bg px-1.5 py-0.5 font-mono text-[11px] text-muted">{product.sku}</span>
                  </div>
                  <div className="shrink-0">
                    <StockMeter product={{ ...product, isLowStock: true }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </DashboardCard>
      </div>

      {data.insights ? <DashboardInsights insights={data.insights} /> : null}

      <section aria-labelledby="recent-heading">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="recent-heading" className="text-[15px] font-bold text-fg">Recent orders</h2>
          <CardLink href="/orders">View all</CardLink>
        </div>
        {data.recentOrders.length === 0 ? (
          <EmptyState icon="orders" title="No orders yet" message="Orders placed in the app will appear here." />
        ) : (
          <DataTable caption="Recent orders" columns={RECENT_COLUMNS} rows={data.recentOrders.slice(0, 5)} getKey={(order) => order.id} />
        )}
      </section>
    </div>
  );
}
