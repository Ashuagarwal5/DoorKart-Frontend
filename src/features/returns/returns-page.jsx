"use client";

import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Dropdown } from "@/components/ui/dropdown";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, toPageSize } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { StatCard } from "@/components/ui/stat-card";
import {
  CardsSkeleton,
  EmptyState,
  QueryView,
  TableSkeleton,
} from "@/components/ui/states";
import { useApiQuery } from "@/hooks/use-api-query";
import { useNow } from "@/hooks/use-now";
import { useUrlParams } from "@/hooks/use-url-params";
import {
  fetchReconciliation,
  fetchReturnPickups,
  fetchReturns,
  fetchReturnsSummary,
} from "@/services/api/returns-api";
import { cn } from "@/utils/cn";
import { formatDateTime } from "@/utils/date";
import { formatCurrency } from "@/utils/money";

import {
  CUSTOMER_REASON_LABEL,
  GOODS_STAGE_LABEL,
  REQUESTED_BY_LABEL,
  RETURN_KIND_LABEL,
  RETURN_STATUS_LABEL,
  RETURN_STATUS_TONE,
  nextStep,
} from "./return-labels";
import { PeriodPicker } from "./period-picker";
import { FAULT_REASON_LABEL } from "./replacement-model";
import { ReplacementReport } from "./replacement-report";
import { StartReturnDialog } from "./start-return-dialog";

const STATUSES = ["REQUESTED", "APPROVED", "COMPLETED", "REJECTED", "WITHDRAWN"];
/** Who opened the case: requested by the customer in the app, or opened by the shop. */
const SOURCES = ["CUSTOMER", "SHOP"];
/** Goods filter: "with the customer" covers both waiting and planned pickups. */
const GOODS_FILTER = {
  WITH_CUSTOMER: "Still with the customer",
  PICKUP_SCHEDULED: GOODS_STAGE_LABEL.PICKUP_SCHEDULED,
  PICKED_UP: "Picked up, to inspect",
  RECEIVED: GOODS_STAGE_LABEL.RECEIVED,
};
const oneOf = (value, allowed) => (allowed.includes(value) ? value : undefined);

/** "3 h", "2 d": how long an open case has been waiting on the shop. */
function waiting(iso, now) {
  const minutes = Math.max(
    0,
    Math.round((now - new Date(iso).getTime()) / 60000),
  );
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h`;
  return `${Math.floor(minutes / 1440)} d`;
}

function buildColumns(now) {
  return [
    {
      key: "order",
      header: "Order",
      cell: (row) => (
        <div>
          <Link
            href={`/orders/${row.orderId}#returns`}
            className="whitespace-nowrap font-mono text-[13px] font-semibold text-primary hover:underline"
          >
            {row.order.orderNumber}
          </Link>
          {row.order.customerId ? (
            <Link
              href={`/customers/${row.order.customerId}`}
              className="block text-xs font-normal text-muted hover:text-primary hover:underline"
            >
              {row.order.customerName}
            </Link>
          ) : (
            <span className="block text-xs font-normal text-muted">
              {row.order.customerName}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "case",
      header: "Case",
      cell: (row) => (
        <div className="flex flex-col items-end gap-1 md:items-start">
          {/* "Approved" alone: what is still due depends on the case and is in Next step. */}
          <Badge tone={RETURN_STATUS_TONE[row.status]}>
            {row.status === "APPROVED"
              ? "Approved"
              : RETURN_STATUS_LABEL[row.status]}
          </Badge>
          <span className="text-xs text-muted">
            {RETURN_KIND_LABEL[row.kind]}
          </span>
          {row.requestedBy === "CUSTOMER" ? (
            <Badge tone="primary">{REQUESTED_BY_LABEL.CUSTOMER}</Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      className: "hidden lg:table-cell",
      cell: (row) =>
        row.requestedBy === "CUSTOMER" ? (
          // The customer's own choice and words, from the app.
          <div className="max-w-xs text-sm" title={row.customerDetails ?? undefined}>
            <p className="font-medium text-fg">
              {CUSTOMER_REASON_LABEL[row.customerReason] ?? row.customerReason}
            </p>
            {row.customerDetails ? (
              <p className="line-clamp-2 break-words text-xs text-muted">
                “{row.customerDetails}”
              </p>
            ) : null}
          </div>
        ) : (
          <div className="max-w-xs text-sm" title={row.reason}>
            {row.kind === "REPLACEMENT" ? (
              <p className="font-medium text-fg">
                {FAULT_REASON_LABEL[row.replacement.faultReason]}
              </p>
            ) : null}
            <p className="line-clamp-2 break-words">{row.reason}</p>
          </div>
        ),
    },
    {
      key: "amount",
      header: "Refund",
      align: "right",
      cell: (row) => row.kind === "REPLACEMENT" ? (
        // No money: the order that brings the good item instead.
        <div className="whitespace-nowrap text-xs text-muted">
          {row.replacement.order ? (
            <Link href={`/orders/${row.replacement.order.id}`} className="font-mono font-semibold text-primary hover:underline">
              {row.replacement.order.orderNumber}
            </Link>
          ) : null}
          <p>{row.replacement.order?.awaitingStock && row.status === "APPROVED" ? "Waiting for stock" : "No refund"}</p>
        </div>
      ) : (
        <div className="whitespace-nowrap">
          <p className="font-bold text-fg">
            {formatCurrency(
              row.approvedAmountPaise ?? row.requestedAmountPaise,
            )}
          </p>
          <p className="text-xs text-muted">
            {row.approvedAmountPaise === null
              ? "Asked for"
              : row.refundPaidAt
                ? "Paid back"
                : "Approved"}
          </p>
        </div>
      ),
    },
    {
      key: "next",
      header: "Next step",
      cell: (row) => {
        const step = nextStep(row);
        // Waiting since the last thing that happened on the case.
        const since =
          row.status === "REQUESTED"
            ? row.createdAt
            : row.status === "APPROVED"
              ? (row.receivedAt ?? row.pickedUpAt ?? row.approvedAt)
              : null;
        return (
          <div className="max-w-56 text-xs">
            <p
              className={cn(
                "flex items-start gap-1.5",
                step.urgent ? "font-medium text-fg" : "text-muted",
              )}
            >
              {step.urgent ? (
                <span
                  aria-hidden="true"
                  className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-warning"
                />
              ) : null}
              {step.text}
            </p>
            {since ? (
              <p className="mt-0.5 text-muted">Waiting {waiting(since, now)}</p>
            ) : null}
            {row.payoutReference ? (
              <p className="mt-0.5 text-muted">Receipt {row.payoutReference}</p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "created",
      header: "Opened",
      className: "hidden xl:table-cell",
      cell: (row) => (
        <span className="whitespace-nowrap text-xs text-muted">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      cell: (row) => (
        <Link
          href={`/orders/${row.orderId}#returns`}
          // The table's shared link style would paint primary text on the primary button.
          className={
            row.status === "REQUESTED" || row.status === "APPROVED"
              ? buttonClass({
                  size: "sm",
                  variant: "primary",
                  className:
                    "!border-transparent !bg-primary !text-on-primary hover:!bg-primary-hover",
                })
              : buttonClass({ size: "sm" })
          }
        >
          {row.status === "REQUESTED" || row.status === "APPROVED"
            ? "Handle"
            : "View"}
        </Link>
      ),
    },
  ];
}

const STEPS = [
  {
    icon: "orders",
    title: "Record it on the order",
    text: "Open the delivered order and choose return, refund, both, or a replacement.",
  },
  {
    icon: "check",
    title: "Approve or reject",
    text: "Set the refund amount. Cash must be recorded as collected first.",
  },
  {
    icon: "returns",
    title: "Collect and inspect",
    text: "Plan a pickup or take the goods at the shop, then inspect and restock what can be sold.",
  },
  {
    icon: "rupee",
    title: "Pay back",
    text: "Hand the cash back at the door or at the shop and record the receipt. The case then closes itself.",
  },
];

/** The workflow in four short steps, shown while there are no cases yet. */
function HowItWorks({ onStart }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-fg">No returns or refunds yet</p>
          <p className="text-sm text-muted">
            Every case starts from a delivered order. This is how one moves
            along:
          </p>
        </div>
        <Button variant="primary" onClick={onStart}>
          <Icon name="plus" className="h-4 w-4" /> Start a return
        </Button>
      </div>
      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-3 rounded-xl bg-bg p-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <Icon name={step.icon} className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-fg">
                <span className="text-muted">{index + 1}.</span> {step.title}
              </p>
              <p className="text-xs text-muted">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ReturnsPage() {
  const url = useUrlParams();
  const now = useNow(true, 60_000);
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [clearingSearch, setClearingSearch] = useState(false);
  const [starting, setStarting] = useState(false);
  const filters = {
    page: url.page,
    limit: toPageSize(url.get("limit")),
    status: oneOf(url.get("status"), STATUSES),
    kind: oneOf(url.get("kind"), Object.keys(RETURN_KIND_LABEL)),
    goodsStage: oneOf(url.get("goods"), Object.keys(GOODS_FILTER)),
    requestedBy: oneOf(url.get("from"), SOURCES),
    // Replacements that cannot go out until the item is in stock.
    awaitingStock: oneOf(url.get("awaitingStock"), ["true"]),
    search: url.get("search") || undefined,
  };
  if (clearingSearch && !filters.search) {
    setClearingSearch(false);
    setSearchResetKey((key) => key + 1);
  }
  const summary = useApiQuery("returns-summary", fetchReturnsSummary);
  const query = useApiQuery(`returns:${JSON.stringify(filters)}`, () =>
    fetchReturns(filters),
  );
  const stats = summary.data;
  const chips = [
    filters.search && {
      label: `Search: ${filters.search}`,
      clear: () => {
        setClearingSearch(true);
        url.set({ search: "" });
      },
    },
    filters.status && {
      label: RETURN_STATUS_LABEL[filters.status],
      clear: () => url.set({ status: "" }),
    },
    filters.kind && {
      label: RETURN_KIND_LABEL[filters.kind],
      clear: () => url.set({ kind: "" }),
    },
    filters.goodsStage && {
      label: GOODS_FILTER[filters.goodsStage],
      clear: () => url.set({ goods: "" }),
    },
    filters.requestedBy && {
      label: REQUESTED_BY_LABEL[filters.requestedBy],
      clear: () => url.set({ from: "" }),
    },
    filters.awaitingStock && {
      label: "Replacements waiting for stock",
      clear: () => url.set({ awaitingStock: "" }),
    },
  ].filter(Boolean);
  const clearAll = () => {
    setClearingSearch(true);
    url.set({ status: "", kind: "", goods: "", from: "", awaitingStock: "", search: "" });
  };
  const showCustomerRequests = () =>
    url.set({ status: "REQUESTED", from: "CUSTOMER", goods: "" });
  const customerRequestsShown =
    filters.status === "REQUESTED" && filters.requestedBy === "CUSTOMER";
  const noCasesAtAll = stats?.total === 0;

  return (
    <>
      <PageHeader
        title="Returns & refunds"
        description="Every return, refund and replacement case, with what each one still needs from the shop."
        actions={
          // With no cases yet, the how-it-works panel carries this button instead.
          noCasesAtAll ? null : (
            <Button variant="primary" onClick={() => setStarting(true)}>
              <Icon name="plus" className="h-4 w-4" /> Start a return
            </Button>
          )
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="All cases"
          icon="returns"
          value={stats?.total}
          loading={!stats}
          active={!filters.status && !filters.goodsStage && !filters.requestedBy && !filters.awaitingStock}
          onClick={() => url.set({ status: "", goods: "", from: "", awaitingStock: "" })}
        />
        <StatCard
          label="To review"
          icon="bell"
          tone="warning"
          value={stats?.requested}
          loading={!stats}
          active={filters.status === "REQUESTED"}
          onClick={() => url.set({ status: "REQUESTED", goods: "" })}
        />
        <StatCard
          label="Pickups"
          icon="delivery"
          tone="warning"
          value={stats?.waitingPickup}
          loading={!stats}
          active={filters.status === "APPROVED" && filters.goodsStage === "WITH_CUSTOMER"}
          onClick={() => url.set({ status: "APPROVED", goods: "WITH_CUSTOMER" })}
        />
        <StatCard
          label="In progress"
          icon="clock"
          tone="info"
          value={stats?.approved}
          loading={!stats}
          active={filters.status === "APPROVED" && !filters.goodsStage}
          onClick={() => url.set({ status: "APPROVED", goods: "" })}
        />
        <StatCard
          label="Completed"
          icon="check"
          tone="success"
          value={stats?.completed}
          loading={!stats}
          active={filters.status === "COMPLETED"}
          onClick={() => url.set({ status: "COMPLETED", goods: "" })}
        />
        <StatCard
          label="Rejected"
          icon="close"
          tone="neutral"
          value={stats?.rejected}
          loading={!stats}
          active={filters.status === "REJECTED"}
          onClick={() => url.set({ status: "REJECTED", goods: "" })}
        />
      </div>
      {stats?.customerRequests > 0 ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary-soft/30 px-4 py-3">
          <p className="flex items-center gap-2 text-sm text-fg">
            <Icon name="bell" className="h-4 w-4 text-primary" />
            <span>
              <strong>{stats.customerRequests}</strong>{" "}
              {stats.customerRequests === 1 ? "return request" : "return requests"}{" "}
              from customers in the app {stats.customerRequests === 1 ? "waits" : "wait"} for your review.
            </span>
          </p>
          {customerRequestsShown ? (
            <Button onClick={() => url.set({ status: "", from: "" })}>Show all cases</Button>
          ) : (
            <Button variant="primary" onClick={showCustomerRequests}>Show them</Button>
          )}
        </div>
      ) : null}
      {stats?.replacementsAwaitingStock > 0 ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/30 bg-warning-soft/40 px-4 py-3">
          <p className="flex items-center gap-2 text-sm text-fg">
            <Icon name="inventory" className="h-4 w-4 text-warning" />
            <span>
              <strong>{stats.replacementsAwaitingStock}</strong>{" "}
              {stats.replacementsAwaitingStock === 1 ? "replacement waits" : "replacements wait"} for stock.
              {stats.replacementsStockReady > 0
                ? ` For ${stats.replacementsStockReady} of them the stock has arrived: keep it aside now.`
                : ""}
            </span>
          </p>
          {filters.awaitingStock ? (
            <Button onClick={() => url.set({ awaitingStock: "" })}>Show all cases</Button>
          ) : (
            <Button variant="primary" onClick={() => url.set({ awaitingStock: "true", status: "", goods: "", from: "", kind: "" })}>Show them</Button>
          )}
        </div>
      ) : null}
      <TodayPickups />
      {/* One panel under the cards: the cash for a period, then the filters for the list below. */}
      <section
        aria-label="Cash and filters"
        className="mb-4 rounded-2xl border border-line bg-surface shadow-sm"
      >
        <CashSection />
        {noCasesAtAll ? null : (
          <div className="border-t border-line p-3">
            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div className="sm:col-span-2">
                <span
                  aria-hidden="true"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted"
                >
                  Search
                </span>
                <SearchInput
                  key={searchResetKey}
                  label="Search cases"
                  placeholder="Order, customer, reason or receipt"
                  defaultValue={filters.search ?? ""}
                  onSearch={(search) => url.set({ search }, { replace: true })}
                  className="!max-w-none"
                />
              </div>
              <Dropdown
                label="Status"
                value={filters.status ?? ""}
                onChange={(value) => url.set({ status: value })}
                options={[
                  { value: "", label: "All statuses" },
                  ...STATUSES.map((value) => ({
                    value,
                    label: RETURN_STATUS_LABEL[value],
                  })),
                ]}
              />
              <Dropdown
                label="Type"
                value={filters.kind ?? ""}
                onChange={(value) => url.set({ kind: value })}
                options={[
                  { value: "", label: "All types" },
                  ...Object.entries(RETURN_KIND_LABEL).map(
                    ([value, label]) => ({ value, label }),
                  ),
                ]}
              />
              <Dropdown
                label="Opened by"
                value={filters.requestedBy ?? ""}
                onChange={(value) => url.set({ from: value })}
                options={[
                  { value: "", label: "Customer or shop" },
                  ...SOURCES.map((value) => ({
                    value,
                    label: REQUESTED_BY_LABEL[value],
                  })),
                ]}
              />
              <Dropdown
                label="Goods"
                value={filters.goodsStage ?? ""}
                onChange={(value) => url.set({ goods: value })}
                options={[
                  { value: "", label: "Anywhere" },
                  ...Object.entries(GOODS_FILTER).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
              />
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
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/15"
                  >
                    {chip.label}
                    <Icon name="close" className="h-3 w-3" />
                  </button>
                ))}
                <Button variant="ghost" onClick={clearAll}>
                  Clear all
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {noCasesAtAll ? (
        <HowItWorks onStart={() => setStarting(true)} />
      ) : (
        <div className="mb-6">
          <QueryView query={query} skeleton={<TableSkeleton />}>
            {(data) =>
              data.items.length === 0 ? (
                <EmptyState
                  icon="returns"
                  title="No cases match"
                  message="Try a different status, type, source or search."
                  action={<Button onClick={clearAll}>Clear filters</Button>}
                />
              ) : (
                <DataTable
                  caption="Return and refund cases"
                  columns={buildColumns(now)}
                  rows={data.items}
                  getKey={(row) => row.id}
                  rowClassName={(row) =>
                    row.status === "REQUESTED"
                      ? "bg-warning-soft/25"
                      : undefined
                  }
                  footer={
                    <Pagination
                      className=""
                      pagination={data.pagination}
                      onPageChange={(page) => url.set({ page })}
                      onLimitChange={(limit) =>
                        url.set({ limit: String(limit) })
                      }
                    />
                  }
                />
              )
            }
          </QueryView>
        </div>
      )}

      {noCasesAtAll ? null : <ReplacementReport />}

      <StartReturnDialog open={starting} onClose={() => setStarting(false)} />
    </>
  );
}

/**
 * Today's planned pickups, with where to go, plus a warning for earlier ones nobody closed. Hidden when
 * there is nothing planned, overdue or waiting for a plan.
 */
function TodayPickups() {
  const query = useApiQuery("returns-pickups-today", (signal) =>
    fetchReturnPickups(undefined, signal),
  );
  const data = query.data;
  if (
    !data ||
    (data.pickups.length === 0 && data.overdue === 0 && data.unscheduled === 0)
  )
    return null;
  return (
    <section
      aria-label="Today's pickups"
      className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-sm"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-fg">
          <Icon name="delivery" className="h-4 w-4 text-primary" />
          Today’s pickups ({data.pickups.length})
        </p>
        <div className="flex flex-wrap gap-1.5">
          {data.overdue > 0 ? (
            <Badge tone="danger">{data.overdue} overdue from earlier days</Badge>
          ) : null}
          {data.unscheduled > 0 ? (
            <Badge tone="warning">{data.unscheduled} waiting for a plan</Badge>
          ) : null}
        </div>
      </div>
      {data.pickups.length === 0 ? (
        <p className="text-xs text-muted">Nothing planned for today.</p>
      ) : (
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          {data.pickups.map((row) => (
            <li key={row.id}>
              <Link
                href={`/orders/${row.orderId}#returns`}
                className="flex h-full items-start gap-3 rounded-xl border border-line p-2.5 hover:border-primary hover:bg-primary-soft/20"
              >
                <span className="w-20 shrink-0 rounded-lg bg-bg px-2 py-1 text-center text-xs font-semibold text-fg">
                  {row.pickupSlot ?? "Any time"}
                </span>
                <span className="min-w-0 text-xs">
                  <span className="block font-mono text-[13px] font-semibold text-primary">
                    {row.order.orderNumber}
                  </span>
                  <span className="block truncate text-fg">
                    {row.order.customerName} · {row.order.area}
                  </span>
                  <span className="block truncate text-muted">
                    {row.items
                      .map((item) => `${item.orderItem.productName} × ${item.quantity}`)
                      .join(", ")}
                    {row.pickupAssigneeName ? ` · ${row.pickupAssigneeName}` : ""}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const TILE = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  primary: "bg-primary-soft text-primary",
  neutral: "bg-bg text-muted",
};

function MoneyTile({ label, hint, icon, tone, amount, signed }) {
  const negative = signed && amount < 0;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
          TILE[tone],
        )}
      >
        <Icon name={icon} className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-muted">{label}</p>
        <p
          className={cn(
            "text-lg font-bold tabular-nums",
            negative ? "text-danger" : "text-fg",
          )}
        >
          {signed && amount > 0 ? "+" : ""}
          {signed && amount < 0 ? "−" : ""}
          {formatCurrency(Math.abs(amount))}
        </p>
        {hint ? (
          <p className="truncate text-[11px] text-muted">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Cash in and cash back for a period, with quick ranges; blank dates mean all time. It sits at the
 * top of the shared panel, so it has no card of its own.
 */
function CashSection() {
  const [period, setPeriod] = useState({ from: "", to: "" });
  const cash = useApiQuery(`cash:${period.from}:${period.to}`, () =>
    fetchReconciliation(period.from, period.to),
  );
  return (
    <div className="space-y-3 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-fg">Cash movement</h2>
          <p className="text-xs text-muted">
            Cash collected on delivery against cash handed back as refunds.
          </p>
        </div>
        <PeriodPicker period={period} onChange={setPeriod} />
      </div>
      <QueryView query={cash} skeleton={<CardsSkeleton count={4} />}>
        {(data) => (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MoneyTile
              label="Cash collected"
              hint="Recorded in the period"
              icon="rupee"
              tone="success"
              amount={data.collectedPaise}
            />
            <MoneyTile
              label="Cash refunded"
              hint="Paid back in the period"
              icon="returns"
              tone="warning"
              amount={data.refundedPaise}
            />
            <MoneyTile
              label="Net cash movement"
              hint="Collected minus refunded"
              icon="chart"
              tone="primary"
              amount={data.netCashMovementPaise}
              signed
            />
            <MoneyTile
              label="Approved, awaiting payout"
              hint="All dates"
              icon="clock"
              tone="neutral"
              amount={data.approvedAwaitingPaise}
            />
          </div>
        )}
      </QueryView>
      <p className="flex items-center gap-1.5 text-[11px] text-muted">
        <Icon name="info" className=" h-3.5 w-3.5 shrink-0" />
        Dates are collection or payout days in IST. A payout may relate to an
        earlier sale, so the net can be negative. These are cash movements, not
        profit.
      </p>
    </div>
  );
}
