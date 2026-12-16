"use client";

import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Dropdown } from "@/components/ui/dropdown";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { DataTable } from "@/components/ui/data-table";
import { DEFAULT_PAGE_SIZE } from "@/components/ui/pagination";
import { PagedTable } from "@/components/ui/paged-table";
import { SearchInput } from "@/components/ui/search-input";
import { EmptyState, QueryView, TableSkeleton } from "@/components/ui/states";
import { orderCategories } from "@/features/categories/category-tree";
import {
  averageOrder,
  change,
  CUSTOMER_LISTS,
  leaders,
  listFor,
  PRODUCT_LISTS,
  withRanks,
} from "@/features/insights/insights-lists";
import { useApiQuery } from "@/hooks/use-api-query";
import { useUrlParams } from "@/hooks/use-url-params";
import { fetchCategories, fetchInsights } from "@/services/api/admin-api";
import { cn } from "@/utils/cn";
import { formatDate, SHOP_TIME_ZONE } from "@/utils/date";
import { formatCurrency } from "@/utils/money";

const VIEWS = [
  { value: "products", label: "Products", icon: "products" },
  { value: "places", label: "Places", icon: "delivery" },
  { value: "customers", label: "Customers", icon: "customers" },
];
const PERIOD_DAYS = [7, 30, 90];
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const dayKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: SHOP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const daysAgo = (days) =>
  dayKey.format(new Date(Date.now() - days * 86_400_000));

const link = "font-semibold text-fg hover:text-primary hover:underline";
const number = (value) => <span className="tabular-nums text-fg">{value}</span>;
const money = (value) => (
  <span className="font-semibold tabular-nums text-fg">
    {formatCurrency(value)}
  </span>
);
const countOrDash = (value, tone) =>
  value > 0 ? (
    <Badge tone={tone}>{value}</Badge>
  ) : (
    <span className="text-muted">—</span>
  );

const dash = <span className="text-muted">—</span>;

/** A date input with its name inside the box, so the filter bar stays one line high. */
function DateField({ label, value, min, max, onChange }) {
  return (
    <label className="flex min-h-10 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm focus-within:border-primary">
      <span className="text-xs font-semibold text-muted">{label}</span>
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(event) => onChange(event.target.value)}
        className="bg-transparent text-fg outline-none"
      />
    </label>
  );
}

/** A figure with a quieter line under it. */
const stacked = (main, note) => (
  <>
    <span className="block font-semibold tabular-nums text-fg">{main}</span>
    <span className="block whitespace-nowrap text-xs text-muted">{note}</span>
  </>
);

/** What went wrong, in words, so one column does the work of three mostly empty ones. */
const problems = (parts) => {
  const found = parts.filter(([count]) => count > 0);
  if (found.length === 0)
    return <span className="text-xs text-muted">None</span>;
  return (
    <span className="inline-flex flex-wrap justify-end gap-1">
      {found.map(([count, label, tone]) => (
        <Badge key={label} tone={tone}>
          {count} {label}
        </Badge>
      ))}
    </span>
  );
};

/** How a product did against the period before. Nothing sold then means it is new to the list. */
function Movement({ product }) {
  const difference = change(product);
  if (product.previousQuantity === 0) return <Badge tone="info">New</Badge>;
  if (difference === 0) return <span className="text-xs text-muted">Same</span>;
  return (
    <Badge tone={difference > 0 ? "success" : "warning"}>
      <Icon
        name={difference > 0 ? "trendUp" : "trendDown"}
        className="mr-1 h-3 w-3"
      />
      {Math.abs(difference)}
    </Badge>
  );
}

const productColumn = {
  key: "product",
  header: "Product",
  cell: (row) => (
    <div className="md:min-w-72">
      <Link href={`/products/${row.id}/edit`} className={link}>
        {row.name}
      </Link>
      <span className="block font-mono text-[11px] text-muted">{row.sku}</span>
    </div>
  ),
};

const PRODUCT_COLUMNS = [
  productColumn,
  {
    key: "sold",
    header: "Sold",
    align: "right",
    cell: (row) => number(row.quantity),
  },
  {
    key: "change",
    header: "Vs before",
    align: "right",
    cell: (row) => <Movement product={row} />,
  },
  {
    key: "share",
    header: "Share of units",
    cell: (row) => <Measure share={row.share} />,
  },
  {
    key: "returned",
    header: "Returned",
    align: "right",
    cell: (row) => countOrDash(row.returnedQuantity, "danger"),
  },
  {
    key: "sales",
    header: "Sales",
    align: "right",
    cell: (row) => money(row.salesPaise),
  },
];

const UNSOLD_COLUMNS = [
  productColumn,
  {
    key: "stock",
    header: "In stock",
    align: "right",
    cell: (row) => number(row.stockQuantity),
  },
  {
    key: "added",
    header: "Added on",
    align: "right",
    cell: (row) => formatDate(row.createdAt),
  },
];

const CUSTOMER_COLUMNS = [
  {
    key: "customer",
    header: "Customer",
    cell: (row) => (
      <div className="md:min-w-72">
        <span className="flex flex-wrap items-center gap-2">
          <Link href={`/customers/${row.id}`} className={link}>
            {row.name}
          </Link>
          {row.reliable ? <Badge tone="success">Reliable</Badge> : null}
          {row.flag !== "NONE" ? (
            <Badge tone="danger">
              {row.flag === "BLOCKED" ? "Blocked" : "Risky COD"}
            </Badge>
          ) : null}
        </span>
        <span className="block text-xs text-muted">{row.mobile}</span>
      </div>
    ),
  },
  {
    key: "orders",
    header: "Orders",
    align: "right",
    cell: (row) => stacked(row.orders, `${row.delivered} delivered`),
  },
  {
    key: "problems",
    header: "Returns & cancels",
    align: "right",
    cell: (row) =>
      problems([
        [row.returns, "returned", "warning"],
        [row.cancelled, "cancelled", "danger"],
      ]),
  },
  {
    key: "last",
    header: "Last order",
    align: "right",
    cell: (row) => formatDate(row.lastOrderAt),
  },
  {
    key: "spend",
    header: "Spent",
    align: "right",
    cell: (row) => money(row.spendPaise),
  },
];

const placeColumns = (header, hrefFor) => [
  {
    key: "place",
    header,
    cell: (row) => (
      <Link href={hrefFor(row)} className={link}>
        {row.name}
      </Link>
    ),
  },
  {
    key: "top",
    header: "Top selling there",
    cell: (row) =>
      row.topProducts.length === 0 ? (
        dash
      ) : (
        <div className="md:min-w-64" title={row.topProducts.join(", ")}>
          {row.topProducts.slice(0, 2).map((name) => (
            <span key={name} className="block text-fg">
              {name}
            </span>
          ))}
          <span className="block text-xs text-muted">
            {row.topQuantity} sold{row.topProducts.length > 1 ? " each" : ""}
            {row.topProducts.length > 2
              ? `, +${row.topProducts.length - 2} more tied`
              : ""}
          </span>
        </div>
      ),
  },
  {
    key: "orders",
    header: "Orders",
    align: "right",
    cell: (row) => stacked(row.orders, `${row.delivered} delivered`),
  },
  {
    key: "problems",
    header: "Problems",
    align: "right",
    cell: (row) =>
      problems([
        [row.cancelled, "cancelled", "warning"],
        [row.failed, "failed", "danger"],
        [row.returns, "returned", "warning"],
      ]),
  },
  {
    key: "average",
    header: "Average order",
    align: "right",
    cell: (row) =>
      averageOrder(row) === null
        ? dash
        : number(formatCurrency(averageOrder(row))),
  },
  {
    key: "share",
    header: "Share of sales",
    cell: (row) => <Measure share={row.share} />,
  },
  {
    key: "sales",
    header: "Sales",
    align: "right",
    cell: (row) => money(row.salesPaise),
  },
];

/** This row's part of the whole list, as a bar and a percentage. */
function Measure({ share }) {
  const percent = Math.round(share * 100);
  return (
    <span className="flex w-36 items-center gap-2">
      <span
        aria-hidden="true"
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"
      >
        <span
          style={{ width: `${percent}%` }}
          className="block h-full rounded-full bg-primary"
        />
      </span>
      <span className="w-9 text-right text-xs tabular-nums text-muted">
        {percent}%
      </span>
    </span>
  );
}

const withShare = (rows, metric) => {
  const total = Math.max(
    1,
    rows.reduce((sum, row) => sum + metric(row), 0),
  );
  return rows.map((row) => ({ ...row, share: metric(row) / total }));
};

/** A choice between a few views of the same panel. */
function Segmented({ label, options, value, onChange }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex max-w-full flex-wrap gap-1 rounded-xl bg-bg p-1"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium",
              active
                ? "bg-surface text-primary shadow-sm"
                : "text-muted hover:text-fg",
            )}
          >
            {option.label}
            {option.count === undefined ? null : (
              <span
                className={cn(
                  "rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                  active
                    ? "bg-primary-soft text-primary"
                    : "bg-surface text-muted",
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

const RANK_TONE = [
  "bg-warning-soft text-warning",
  "bg-bg text-muted",
  "bg-bg text-muted",
];

function Rank({ rank }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums",
        RANK_TONE[Math.min(rank, 3) - 1],
      )}
    >
      {rank}
    </span>
  );
}

const rankColumn = {
  key: "rank",
  header: "#",
  cell: (row) => <Rank rank={row.rank} />,
};

/** The first few of one ranking. Equals share a number, so nobody is hidden behind a single name. */
function Leaderboard({ icon, title, rows, metric, value, onOpen }) {
  const { shown, moreTied } = leaders(rows, metric);
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-surface p-3.5 shadow-sm">
      <header className="mb-2.5 flex items-center gap-2 border-b border-line pb-2.5">
        <Icon name={icon} className="h-4 w-4 shrink-0 text-primary" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">
          {title}
        </h2>
        <button
          type="button"
          onClick={onOpen}
          className="shrink-0 text-xs font-semibold text-primary hover:underline"
        >
          View all
        </button>
      </header>
      {shown.length === 0 ? (
        <p className="text-sm text-muted">Nothing yet.</p>
      ) : (
        <ol className="space-y-1.5">
          {shown.map((row) => (
            <li key={row.id} className="flex items-center gap-2.5 text-sm">
              <Rank rank={row.rank} />
              <span
                className="min-w-0 flex-1 truncate font-medium text-fg"
                title={row.name}
              >
                {row.name}
              </span>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-muted">
                {value(row)}
              </span>
            </li>
          ))}
        </ol>
      )}
      {moreTied > 0 ? (
        <p className="mt-2 text-xs text-muted">
          +{moreTied} more tied at #{shown[shown.length - 1].rank}
        </p>
      ) : null}
    </section>
  );
}

/**
 * The body of the panel: its choices and a search box on one line, then the table, edge to edge.
 * Places keep the number they earned before searching.
 */
/** A short list needs no pager under it. */
const List = (props) =>
  props.rows.length > DEFAULT_PAGE_SIZE ? (
    <PagedTable {...props} />
  ) : (
    <DataTable {...props} />
  );

function Table({ toolbar, hint, rows, columns, caption, empty, searchLabel }) {
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const found = needle
    ? rows.filter((row) =>
        [row.name, row.sku, row.mobile].some((text) =>
          text?.toLowerCase().includes(needle),
        ),
      )
    : rows;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4">
        {toolbar}
        {rows.length > 0 ? (
          <SearchInput
            key={searchLabel}
            label={searchLabel}
            placeholder={searchLabel}
            defaultValue=""
            onSearch={setSearch}
            className="w-full sm:w-72"
          />
        ) : null}
      </div>
      <p className="px-4 py-3 text-xs text-muted">{hint}</p>
      {found.length === 0 ? (
        <div className="border-t border-line p-4">
          <EmptyState
            icon={needle ? "search" : "insights"}
            title={needle ? "No match" : "Nothing to show"}
            message={
              needle ? "Nothing in this list matches your search." : empty
            }
          />
        </div>
      ) : (
        <div className="max-md:border-t max-md:border-line max-md:p-4">
          <List
            bare
            caption={caption}
            columns={columns}
            rows={found}
            getKey={(row) => row.id}
          />
        </div>
      )}
    </>
  );
}

const ranked = (list, rows) =>
  list.metric
    ? withRanks(list.pick([...rows]), list.metric)
    : list.pick([...rows]);

function Products({ data, show, onShow }) {
  const selected = listFor(PRODUCT_LISTS, show);
  const chips = PRODUCT_LISTS.map((list) => ({
    value: list.value,
    label: list.label,
    count: list.pick ? list.pick([...data.products]).length : data.unsoldCount,
  }));
  const rows = selected.pick
    ? withShare(ranked(selected, data.products), (row) => row.quantity)
    : data.unsold;
  const more =
    selected.value === "unsold" && data.unsoldCount > data.unsold.length
      ? ` Showing the ${data.unsold.length} with the most stock.`
      : "";
  return (
    <Table
      key={selected.value}
      toolbar={
        <Segmented
          label="Product list"
          options={chips}
          value={selected.value}
          onChange={onShow}
        />
      }
      hint={`${selected.hint}.${more}`}
      caption={selected.label}
      searchLabel="Search product or SKU"
      rows={rows}
      columns={
        selected.pick
          ? [
              rankColumn,
              ...PRODUCT_COLUMNS.filter(
                (column) =>
                  column.key !== "returned" ||
                  rows.some((row) => row.returnedQuantity > 0),
              ),
            ]
          : UNSOLD_COLUMNS
      }
      empty="No products match this list. Try a longer period or fewer filters."
    />
  );
}

function Places({ data, show, onShow }) {
  const byPincode = show === "pincode";
  const dates = `&from=${data.range.from}&to=${data.range.to}`;
  const columns = byPincode
    ? placeColumns(
        "Pincode",
        (row) => `/orders?pincode=${encodeURIComponent(row.name)}${dates}`,
      )
    : placeColumns(
        "Area",
        (row) => `/orders?area=${encodeURIComponent(row.name)}${dates}`,
      );
  const places = byPincode ? data.pincodes : data.areas;
  return (
    <Table
      key={byPincode ? "pincode" : "area"}
      toolbar={
        <Segmented
          label="Group places by"
          options={[
            { value: "area", label: "By area", count: data.areas.length },
            {
              value: "pincode",
              label: "By pincode",
              count: data.pincodes.length,
            },
          ]}
          value={byPincode ? "pincode" : "area"}
          onChange={onShow}
        />
      }
      hint="Where orders came from, highest sales first, and what sells most there."
      caption="Orders by place"
      searchLabel={byPincode ? "Search pincode" : "Search area"}
      rows={withShare(
        withRanks(places, (row) => row.salesPaise),
        (row) => row.salesPaise,
      )}
      columns={[rankColumn, ...columns]}
      empty="No orders match the chosen period and filters."
    />
  );
}

function Customers({ data, show, onShow }) {
  const selected = listFor(CUSTOMER_LISTS, show);
  const chips = CUSTOMER_LISTS.map((list) => ({
    value: list.value,
    label: list.label,
    count: list.pick([...data.customers]).length,
  }));
  return (
    <Table
      key={selected.value}
      toolbar={
        <Segmented
          label="Customer list"
          options={chips}
          value={selected.value}
          onChange={onShow}
        />
      }
      hint={`${selected.hint}.`}
      caption={selected.label}
      searchLabel="Search name or mobile"
      rows={ranked(selected, data.customers)}
      columns={
        selected.metric ? [rankColumn, ...CUSTOMER_COLUMNS] : CUSTOMER_COLUMNS
      }
      empty="No customers match this list. Try a longer period or fewer filters."
    />
  );
}

function Views({ data, view, show, onShow, open }) {
  return (
    <section className="rounded-2xl border border-line bg-surface shadow-sm">
      <div
        role="group"
        aria-label="Insight type"
        className="grid grid-cols-3 border-b border-line sm:flex sm:px-2"
      >
        {VIEWS.map((entry) => (
          <button
            key={entry.value}
            type="button"
            aria-pressed={entry.value === view}
            onClick={() => open(entry.value, "")}
            className={cn(
              "-mb-px flex min-h-12 items-center justify-center gap-2 border-b-2 px-5 text-sm font-semibold",
              entry.value === view
                ? "border-primary text-primary"
                : "border-transparent text-muted hover:text-fg",
            )}
          >
            <Icon name={entry.icon} className="h-4 w-4" />
            {entry.label}
          </button>
        ))}
      </div>
      {view === "products" ? (
        <Products data={data} show={show} onShow={onShow} />
      ) : null}
      {view === "places" ? (
        <Places data={data} show={show} onShow={onShow} />
      ) : null}
      {view === "customers" ? (
        <Customers data={data} show={show} onShow={onShow} />
      ) : null}
    </section>
  );
}

function Leaderboards({ data, open }) {
  const best = listFor(PRODUCT_LISTS, "best");
  const trending = listFor(PRODUCT_LISTS, "trending");
  const buyers = listFor(CUSTOMER_LISTS, "best");
  return (
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Leaderboard
        icon="star"
        title="Top selling products"
        rows={best.pick([...data.products])}
        metric={best.metric}
        value={(row) => `${row.quantity} sold`}
        onOpen={() => open("products", "best")}
      />
      <Leaderboard
        icon="trendUp"
        title="Trending products"
        rows={trending.pick([...data.products])}
        metric={trending.metric}
        value={(row) => `+${change(row)}`}
        onOpen={() => open("products", "trending")}
      />
      <Leaderboard
        icon="delivery"
        title="Top selling areas"
        rows={data.areas}
        metric={(row) => row.salesPaise}
        value={(row) => formatCurrency(row.salesPaise)}
        onOpen={() => open("places", "area")}
      />
      <Leaderboard
        icon="customers"
        title="Best customers"
        rows={buyers.pick([...data.customers])}
        metric={buyers.metric}
        value={(row) => formatCurrency(row.spendPaise)}
        onOpen={() => open("customers", "best")}
      />
    </div>
  );
}

export function InsightsPage() {
  const url = useUrlParams();
  const view =
    VIEWS.find((entry) => entry.value === url.get("view"))?.value ?? "products";
  const show = url.get("show");
  const filters = {
    from: DAY_PATTERN.test(url.get("from")) ? url.get("from") : undefined,
    to: DAY_PATTERN.test(url.get("to")) ? url.get("to") : undefined,
    area: url.get("area") || undefined,
    pincode: url.get("pincode") || undefined,
    categoryId: url.get("categoryId") || undefined,
  };
  const query = useApiQuery(`insights:${JSON.stringify(filters)}`, (signal) =>
    fetchInsights(filters, signal),
  );
  const categories = useApiQuery("categories", fetchCategories);
  const range = query.data?.range;
  const activeDays = !filters.to ? range?.days : undefined;

  // The last answer is kept while new filters load, so the cards stay in place above the filters
  // and the dropdowns stay filled.
  const [latest, setLatest] = useState(null);
  if (query.data && query.data !== latest) setLatest(query.data);
  const options = latest?.options ?? { areas: [], pincodes: [] };
  const open = (nextView, nextShow) =>
    url.set({ view: nextView === "products" ? "" : nextView, show: nextShow });

  const categoryOptions =
    categories.status === "success"
      ? orderCategories(categories.data).map(({ category, label }) => ({
          value: category.id,
          label,
        }))
      : [];
  const asOptions = (all, values) => [
    { value: "", label: all },
    ...values.map((value) => ({ value, label: value })),
  ];
  const filtered =
    filters.area ||
    filters.pincode ||
    filters.categoryId ||
    filters.from ||
    filters.to;

  return (
    <>
      <PageHeader
        title="Insights"
        description={
          range
            ? `Orders placed from ${formatDate(`${range.from}T12:00:00Z`)} to ${formatDate(`${range.to}T12:00:00Z`)}`
            : "What sells, where orders come from and who buys."
        }
      />

      {latest ? <Leaderboards data={latest} open={open} /> : null}

      <div className="mb-4 rounded-2xl border border-line bg-surface p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Period"
            options={PERIOD_DAYS.map((days) => ({
              value: days,
              label: `${days} days`,
            }))}
            value={activeDays}
            onChange={(days) =>
              url.set({ from: days === 30 ? "" : daysAgo(days - 1), to: "" })
            }
          />
          <Dropdown
            hideLabel
            className="min-w-36 flex-1"
            label="Area"
            value={filters.area ?? ""}
            options={asOptions("All areas", options.areas)}
            onChange={(area) => url.set({ area })}
          />
          <Dropdown
            hideLabel
            className="min-w-36 flex-1"
            label="Pincode"
            value={filters.pincode ?? ""}
            options={asOptions("All pincodes", options.pincodes)}
            onChange={(pincode) => url.set({ pincode })}
          />
          <Dropdown
            hideLabel
            className="min-w-44 flex-1"
            label="Category"
            value={filters.categoryId ?? ""}
            options={[
              { value: "", label: "All categories" },
              ...categoryOptions,
            ]}
            onChange={(categoryId) => url.set({ categoryId })}
          />
          <DateField
            label="From"
            value={filters.from ?? ""}
            max={filters.to}
            onChange={(from) => url.set({ from })}
          />
          <DateField
            label="To"
            value={filters.to ?? ""}
            min={filters.from}
            onChange={(to) => url.set({ to })}
          />
          {filtered ? (
            <button
              type="button"
              onClick={() =>
                url.set({
                  area: "",
                  pincode: "",
                  categoryId: "",
                  from: "",
                  to: "",
                })
              }
              className="min-h-10 px-2 text-sm font-semibold text-primary hover:underline"
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>

      <QueryView query={query} skeleton={<TableSkeleton />}>
        {(data) => (
          <Views
            data={data}
            view={view}
            show={show}
            onShow={(value) => url.set({ show: value })}
            open={open}
          />
        )}
      </QueryView>
    </>
  );
}
