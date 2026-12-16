"use client";

import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Dropdown } from "@/components/ui/dropdown";
import { TextField } from "@/components/ui/field";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination, toPageSize } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState, QueryView, TableSkeleton } from "@/components/ui/states";
import { Tooltip } from "@/components/ui/tooltip";
import { useApiQuery } from "@/hooks/use-api-query";
import { useNow } from "@/hooks/use-now";
import { useUrlParams } from "@/hooks/use-url-params";
import {
  fetchCustomers,
  fetchCustomersSummary,
} from "@/services/api/admin-api";
import { cn } from "@/utils/cn";
import {
  customerInitials,
  customerTags,
  timeAgo,
  whatsAppLink,
} from "@/utils/customer";
import { formatDate } from "@/utils/date";
import { formatCurrency } from "@/utils/money";

/** The same names as the tags on each row, so what you see is what you can filter by. */
const SEGMENT_OPTIONS = [
  { value: "", label: "All tags" },
  { value: "regular", label: "Regular (5+ orders)" },
  { value: "repeat", label: "Repeat (2 to 4 orders)" },
  { value: "returning", label: "Repeat buyers (2+ orders)" },
  { value: "first", label: "First order" },
  { value: "new", label: "No orders yet" },
  { value: "open", label: "Order in progress" },
  { value: "cash", label: "Owes cash" },
  { value: "refund_due", label: "Return pending" },
  { value: "returns", label: "Has any return or refund" },
  { value: "lapsed", label: "Lapsed (quiet 60+ days)" },
];
const SORT_OPTIONS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "last_order", label: "Ordered most recently" },
  { value: "spend_desc", label: "Highest spend" },
  { value: "orders_desc", label: "Most orders" },
  { value: "name_asc", label: "Name A to Z" },
];
const FLAG_OPTIONS = [
  { value: "", label: "Any flag" },
  { value: "flagged", label: "Any flagged" },
  { value: "RISKY_COD", label: "Risky COD" },
  { value: "BLOCKED", label: "Blocked" },
];
const FLAGS = FLAG_OPTIONS.map((option) => option.value).filter(Boolean);
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const day = (value) => (DAY_PATTERN.test(value) ? value : undefined);
const dayText = (value) => formatDate(`${value}T12:00:00`);
const rangeLabel = (name, from, to) =>
  `${name} ${from ? dayText(from) : "any"} – ${to ? dayText(to) : "any"}`;

const SEGMENTS = SEGMENT_OPTIONS.map((option) => option.value).filter(Boolean);
const SORTS = SORT_OPTIONS.map((option) => option.value);

const ICON_LINK =
  "flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface !p-0 hover:bg-primary-soft";

const oneOf = (value, allowed) => (allowed.includes(value) ? value : undefined);

function Avatar({ name }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary"
    >
      {customerInitials(name)}
    </span>
  );
}

function buildColumns(now) {
  return [
    {
      key: "name",
      header: "Customer",
      cell: (customer) => (
        <div className="flex items-center gap-3">
          <Avatar name={customer.name} />
          <div className="min-w-0">
            <Link
              href={`/customers/${customer.id}`}
              className="block break-words font-semibold text-fg hover:text-primary hover:underline"
            >
              {customer.name}
            </Link>
            <p className="text-xs text-muted">{customer.mobile}</p>
          </div>
        </div>
      ),
    },
    {
      key: "orders",
      header: "Orders",
      align: "right",
      cell: (customer) => (
        <div>
          <p className="font-semibold tabular-nums text-fg">
            {customer.orderCount}
          </p>
          {customer.cancelledCount > 0 ? (
            <p className="text-xs text-muted">
              {customer.cancelledCount} cancelled
              {customer.cancelledByCustomerCount > 0
                ? ` (${customer.cancelledByCustomerCount} by them)`
                : ""}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "returns",
      header: "Returns",
      align: "right",
      cell: (customer) =>
        customer.returnCount > 0 ? (
          <div>
            <p className="font-semibold tabular-nums text-fg">
              {customer.returnCount}
            </p>
            {customer.openReturnCount > 0 ? (
              <p className="text-xs font-medium text-warning">
                {customer.openReturnCount} pending
              </p>
            ) : null}
            {customer.refundedPaise > 0 ? (
              <p className="whitespace-nowrap text-xs text-muted">
                {formatCurrency(customer.refundedPaise)} refunded
              </p>
            ) : null}
          </div>
        ) : (
          <span className="text-muted">0</span>
        ),
    },
    {
      key: "tags",
      header: "Tags",
      className: "hidden lg:table-cell",
      cell: (customer) => (
        <div className="flex max-w-52 flex-wrap gap-1">
          {customerTags(customer, now).map((tag) => (
            <span key={tag.label} title={tag.hint}>
              <Badge tone={tag.tone}>{tag.label}</Badge>
            </span>
          ))}
        </div>
      ),
    },
    {
      key: "value",
      header: "Total purchases",
      align: "right",
      cell: (customer) => (
        <div>
          <p className="whitespace-nowrap text-[15px] font-bold text-fg">
            {formatCurrency(customer.totalOrderValuePaise)}
          </p>
          {customer.averageOrderPaise > 0 ? (
            <p className="whitespace-nowrap text-xs text-muted">
              {formatCurrency(customer.averageOrderPaise)} per order
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "cash",
      header: "Cash owed",
      align: "right",
      className: "hidden xl:table-cell",
      cell: (customer) =>
        customer.cashPendingPaise > 0 ? (
          <span className="whitespace-nowrap font-semibold text-warning">
            {formatCurrency(customer.cashPendingPaise)}
          </span>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: "last",
      header: "Last order",
      className: "xl:pl-6",
      cell: (customer) =>
        customer.lastOrderAt ? (
          <div>
            <p className="whitespace-nowrap text-fg">
              {timeAgo(customer.lastOrderAt, now)}
            </p>
            <p className="whitespace-nowrap text-xs text-muted">
              {formatDate(customer.lastOrderAt)}
            </p>
          </div>
        ) : (
          <span className="text-muted">Never</span>
        ),
    },
    {
      key: "joined",
      header: "Joined",
      className: "hidden 2xl:table-cell",
      cell: (customer) => formatDate(customer.createdAt),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      cell: (customer) => {
        const whatsApp = whatsAppLink(customer.mobile);
        return (
          <div className="flex items-center justify-end gap-1.5">
            <Tooltip label="Call">
              <a
                href={`tel:${customer.mobile}`}
                aria-label={`Call ${customer.name}`}
                className={cn(ICON_LINK, "text-muted")}
              >
                <Icon name="call" className="h-4 w-4" />
              </a>
            </Tooltip>
            {whatsApp ? (
              <Tooltip label="WhatsApp">
                <a
                  href={whatsApp}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`WhatsApp ${customer.name}`}
                  className={cn(ICON_LINK, "text-success")}
                >
                  <Icon name="whatsapp" className="h-4 w-4" />
                </a>
              </Tooltip>
            ) : null}
            <Tooltip label="View customer">
              <Link
                href={`/customers/${customer.id}`}
                aria-label={`View ${customer.name}`}
                className={cn(ICON_LINK, "text-primary")}
              >
                <Icon name="eye" className="h-[18px] w-[18px]" />
              </Link>
            </Tooltip>
          </div>
        );
      },
    },
  ];
}

export function CustomersPage() {
  const url = useUrlParams();
  const now = useNow(true, 60_000);
  const [searchResetKey, setSearchResetKey] = useState(0);

  const filters = {
    page: url.page,
    limit: toPageSize(url.get("limit")),
    search: url.get("search") || undefined,
    segment: oneOf(url.get("segment"), SEGMENTS),
    sort: oneOf(url.get("sort"), SORTS),
    flag: oneOf(url.get("flag"), FLAGS),
    joinedFrom: day(url.get("joinedFrom")),
    joinedTo: day(url.get("joinedTo")),
    orderedFrom: day(url.get("orderedFrom")),
    orderedTo: day(url.get("orderedTo")),
  };
  const query = useApiQuery(`customers:${JSON.stringify(filters)}`, () =>
    fetchCustomers(filters),
  );
  const summary = useApiQuery("customers-summary", fetchCustomersSummary);
  const stats = summary.status === "success" ? summary.data : null;

  const chips = [
    filters.search && {
      label: `Search: ${filters.search}`,
      clear: () => {
        setSearchResetKey((key) => key + 1);
        url.set({ search: "" });
      },
    },
    filters.segment && {
      label: SEGMENT_OPTIONS.find((option) => option.value === filters.segment)
        .label,
      clear: () => url.set({ segment: "" }),
    },
    filters.flag && {
      label: FLAG_OPTIONS.find((option) => option.value === filters.flag).label,
      clear: () => url.set({ flag: "" }),
    },
    (filters.joinedFrom || filters.joinedTo) && {
      label: rangeLabel("Joined", filters.joinedFrom, filters.joinedTo),
      clear: () => url.set({ joinedFrom: "", joinedTo: "" }),
    },
    (filters.orderedFrom || filters.orderedTo) && {
      label: rangeLabel("Last order", filters.orderedFrom, filters.orderedTo),
      clear: () => url.set({ orderedFrom: "", orderedTo: "" }),
    },
  ].filter(Boolean);
  const clearAll = () => {
    setSearchResetKey((key) => key + 1);
    url.set({
      search: "",
      segment: "",
      flag: "",
      joinedFrom: "",
      joinedTo: "",
      orderedFrom: "",
      orderedTo: "",
    });
  };

  return (
    <>
      <PageHeader
        title="Customers"
        description="Everyone who has ordered from the shop, and how they are doing."
      />

      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          label="All customers"
          icon="customers"
          value={stats?.totalCustomers}
          loading={!stats}
          active={!filters.segment}
          onClick={() => url.set({ segment: "" })}
        />
        <StatCard
          label="Repeat buyers"
          icon="refresh"
          tone="success"
          value={stats?.repeatCustomers}
          loading={!stats}
          active={filters.segment === "returning"}
          onClick={() => url.set({ segment: "returning" })}
        />
        <StatCard
          label="Owe cash"
          icon="rupee"
          tone="warning"
          value={stats?.owingCash}
          loading={!stats}
          active={filters.segment === "cash"}
          onClick={() => url.set({ segment: "cash" })}
        />
        <StatCard
          label="Returns pending"
          icon="returns"
          tone="warning"
          value={stats?.openReturns}
          loading={!stats}
          active={filters.segment === "refund_due"}
          onClick={() => url.set({ segment: "refund_due" })}
        />
        <StatCard
          label="Flagged"
          icon="alert"
          tone="warning"
          value={stats?.flagged}
          loading={!stats}
          active={filters.flag === "flagged"}
          onClick={() => url.set({ flag: "flagged" })}
        />
        <StatCard
          label="Not ordered yet"
          icon="eyeOff"
          tone="neutral"
          value={stats?.neverOrdered}
          loading={!stats}
          active={filters.segment === "new"}
          onClick={() => url.set({ segment: "new" })}
        />
      </div>

      {stats ? (
        <p className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
          <span>
            Total purchases{" "}
            <strong className="text-fg">
              {formatCurrency(stats.totalSpendPaise)}
            </strong>
          </span>
          <span>
            Cash to collect{" "}
            <strong className="text-fg">
              {formatCurrency(stats.cashPendingPaise)}
            </strong>
          </span>
          <span>
            Joined this month{" "}
            <strong className="text-fg">{stats.newThisMonth}</strong>
          </span>
          <span>
            Quiet for 60+ days{" "}
            <strong className="text-fg">{stats.lapsed}</strong>
          </span>
        </p>
      ) : null}

      <div className="mb-4 rounded-2xl border border-line bg-surface p-3 shadow-sm">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <span
              aria-hidden="true"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.06em] text-muted"
            >
              Search
            </span>
            <SearchInput
              key={searchResetKey}
              label="Search customers"
              placeholder="Name or mobile number"
              defaultValue={filters.search ?? ""}
              onSearch={(search) => url.set({ search }, { replace: true })}
              className="w-full"
            />
          </div>
          <Dropdown
            label="Tag"
            value={filters.segment ?? ""}
            options={SEGMENT_OPTIONS}
            onChange={(segment) => url.set({ segment })}
          />
          <Dropdown
            label="Flag"
            value={filters.flag ?? ""}
            options={FLAG_OPTIONS}
            onChange={(flag) => url.set({ flag })}
          />
          <Dropdown
            label="Sort by"
            value={filters.sort ?? "newest"}
            options={SORT_OPTIONS}
            onChange={(sort) =>
              url.set({ sort: sort === "newest" ? "" : sort })
            }
          />
          <TextField
            label="Joined from"
            type="date"
            value={filters.joinedFrom ?? ""}
            max={filters.joinedTo}
            onChange={(event) => url.set({ joinedFrom: event.target.value })}
          />
          <TextField
            label="Joined to"
            type="date"
            value={filters.joinedTo ?? ""}
            min={filters.joinedFrom}
            onChange={(event) => url.set({ joinedTo: event.target.value })}
          />
          <TextField
            label="Last order from"
            type="date"
            value={filters.orderedFrom ?? ""}
            max={filters.orderedTo}
            onChange={(event) => url.set({ orderedFrom: event.target.value })}
          />
          <TextField
            label="Last order to"
            type="date"
            value={filters.orderedTo ?? ""}
            min={filters.orderedFrom}
            onChange={(event) => url.set({ orderedTo: event.target.value })}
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

      <QueryView
        query={query}
        skeleton={<TableSkeleton />}
        empty={(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon="customers"
              title={
                chips.length > 0 ? "No customers match" : "No customers yet"
              }
              message={
                chips.length > 0
                  ? "Try a different name, number or filter."
                  : "Customers appear here after their first order."
              }
              action={
                chips.length > 0 ? (
                  <Button onClick={clearAll}>Clear filters</Button>
                ) : undefined
              }
            />
          ) : null
        }
      >
        {(data) => (
          <DataTable
            caption="Customers"
            columns={buildColumns(now)}
            rows={data.items}
            getKey={(customer) => customer.id}
            rowClassName={(customer) =>
              customer.flag === "BLOCKED" ? "bg-danger-soft/40" : undefined
            }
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
    </>
  );
}
