"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { Fragment, useState } from "react";

import { Icon } from "@/components/ui/icons";
import { ProductThumb } from "@/components/products/product-thumb";
import { ActiveBadge } from "@/components/ui/status-badge";
import { StockMeter } from "@/features/inventory/stock-meter";
import { formatDate, formatDateTime } from "@/utils/date";
import { formatCurrency } from "@/utils/money";
import { cn } from "@/utils/cn";

export function categoryLabel(product) {
  return product.category.path?.length ? product.category.path.join(' › ') : product.category.name;
}

export function productKindLabel(product) {
  if (product.kind === "COMBO") return "Combo pack";
  return product.variants?.length
    ? `${product.variants.length} quantity packs`
    : "Single unit";
}

/** Available stock as one pill: out, low (at or under the threshold) or fine. */
export function StockHealth({ product }) {
  const available = product.availableQuantity;
  const [tone, text] =
    available <= 0
      ? ["bg-danger-soft text-danger ring-danger/20", "Out of stock"]
      : product.isLowStock
        ? [
            "bg-warning-soft text-warning ring-warning/20",
            `${available} avail · Low`,
          ]
        : [
            "bg-success-soft text-success ring-success/20",
            `${available} in stock`,
          ];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1",
        tone,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {text}
    </span>
  );
}

export function CategoryChip({ product }) {
  return (
    <span className="block whitespace-nowrap leading-snug">
      <span className="block text-[13px] font-medium text-fg">{product.category.name}</span>
      {product.category.path?.length > 1 ? <span className="block max-w-56 truncate text-xs text-muted" title={product.category.path.join(' › ')}>{product.category.path.slice(0, -1).join(' › ')}</span> : null}
    </span>
  );
}

export function SkuTag({ sku }) {
  return (
    <span className="inline-block max-w-40 truncate rounded-full bg-bg px-2.5 py-0.5 text-xs font-medium text-muted ring-1 ring-line">
      {sku}
    </span>
  );
}

function Price({ product }) {
  const isSale = product.saleStatus === "ACTIVE";
  const price = isSale ? product.salePricePaise : product.sellingPricePaise;
  const off = product.mrpPaise - price;
  return (
    <span className="flex flex-col items-end whitespace-nowrap leading-snug">
      <span className={cn("text-[15px] font-bold", isSale ? "text-danger" : "text-fg")}>
        {formatCurrency(price)}
      </span>
      {off > 0 ? (
        <span className="text-xs">
          <span className="text-muted line-through">{formatCurrency(product.mrpPaise)}</span>{" "}
          <span className="font-semibold text-success">{Math.round((off / product.mrpPaise) * 100)}% off</span>
        </span>
      ) : null}
      <SaleBadge product={product} />
    </span>
  );
}

/** "Sale · ends 16 Dec, 9:04 pm" while a sale runs, "Sale starts …" before it. Nothing otherwise. */
function SaleBadge({ product }) {
  if (product.saleStatus !== "ACTIVE" && product.saleStatus !== "SCHEDULED") return null;
  const isActive = product.saleStatus === "ACTIVE";
  const when = isActive ? product.saleEndsAt : product.saleStartsAt;
  return (
    <span
      title={isActive ? "A timed sale is running" : "A timed sale is scheduled"}
      className={cn(
        "mt-1 inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
        isActive ? "bg-danger-soft text-danger" : "bg-warning-soft text-warning",
      )}
    >
      {isActive ? "Sale · ends " : "Sale starts "}
      {formatDateTime(when)}
    </span>
  );
}

const ICON_BUTTON =
  "flex h-8 w-8 items-center justify-center rounded-md border border-line bg-surface transition-colors disabled:opacity-50";

/** View, edit and activate/deactivate, as icons only; the name shows on hover and to screen readers. */
function RowActions({ product, busy, onView, onActivate, onDeactivate }) {
  return (
    <div className="flex justify-end gap-1.5">
      <button
        type="button"
        onClick={() => onView(product)}
        title="View"
        aria-label={`View ${product.name}`}
        className={cn(ICON_BUTTON, "text-muted hover:bg-bg hover:text-fg")}
      >
        <Icon name="eye" className="h-[18px] w-[18px]" />
      </button>
      <Link
        href={`/products/${product.id}/edit`}
        title="Edit"
        aria-label={`Edit ${product.name}`}
        className={cn(ICON_BUTTON, "text-primary hover:bg-primary-soft")}
      >
        <Icon name="edit" className="h-[18px] w-[18px]" />
      </Link>
      {product.isActive ? (
        <button
          type="button"
          onClick={() => onDeactivate(product)}
          title="Deactivate"
          aria-label={`Deactivate ${product.name}`}
          className={cn(ICON_BUTTON, "text-danger hover:bg-danger-soft")}
        >
          <Icon name="power" className="h-[18px] w-[18px]" />
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => onActivate(product)}
          title="Activate"
          aria-label={`Activate ${product.name}`}
          className={cn(ICON_BUTTON, "text-success hover:bg-success-soft")}
        >
          <Icon
            name="power"
            className={cn("h-[18px] w-[18px]", busy && "animate-pulse")}
          />
        </button>
      )}
    </div>
  );
}

function Fact({ label, value, tone }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">
        {label}
      </dt>
      <dd className={cn("mt-0.5 truncate text-sm font-semibold text-fg", tone)}>
        {value}
      </dd>
    </div>
  );
}

/** The expanded row: the details that do not fit in the columns, in one set of tiles. */
function ProductDetails({ product }) {
  const available = product.availableQuantity;
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
    >
      <div className="flex flex-col rounded-lg border border-line bg-surface p-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          Description
        </p>
        <p className="mt-1.5 line-clamp-4 text-sm leading-relaxed text-fg">
          {product.description}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
          {product.isFeatured ? (
            <span className="rounded-md bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">
              Featured
            </span>
          ) : null}
          {product.isNew ? (
            <span className="rounded-md bg-info-soft px-2 py-0.5 text-xs font-semibold text-info">
              New arrival
            </span>
          ) : null}
          <Link
            href={`/inventory?search=${encodeURIComponent(product.sku)}`}
            className="ml-auto text-xs font-semibold text-primary hover:underline"
          >
            Adjust stock →
          </Link>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Fact label="On hand" value={product.stockQuantity} />
        <Fact label="Reserved" value={product.reservedQuantity} />
        <Fact
          label="Available"
          value={available}
          tone={
            available <= 0
              ? "text-danger"
              : product.isLowStock
                ? "text-warning"
                : "text-success"
          }
        />
        <Fact label="Alert at" value={`${product.lowStockThreshold} units`} />
        <Fact label="Brand" value={product.brand ?? "—"} />
        <Fact label="Category" value={categoryLabel(product)} />
        <Fact label="Type" value={productKindLabel(product)} />
        <Fact label="Slug" value={product.slug} />
        <Fact label="Added" value={formatDate(product.createdAt)} />
      </dl>
    </motion.div>
  );
}

/** What is on the shelf, what open orders hold and who waits for it, under the availability pill. */
function StockCounts({ product }) {
  return (
    <span className="whitespace-nowrap text-xs text-muted">
      <b className="font-semibold text-fg">{product.stockQuantity}</b> on hand ·{" "}
      <b className="font-semibold text-fg">{product.reservedQuantity}</b>{" "}
      reserved
      {product.waitingCount ? (
        <span className="block font-semibold text-info">
          {product.waitingCount} waiting for it
        </span>
      ) : null}
    </span>
  );
}

const thumbUrl = (product) =>
  product.images.find((media) => media.mediaType === "IMAGE")?.url;

/**
 * The products grid. Click a row (or its arrow) to expand its details. Phones and small
 * tablets get one card per product instead of a sideways-scrolling table.
 */
export function ProductTable({
  rows,
  density,
  busyIds,
  onView,
  onActivate,
  onDeactivate,
}) {
  const [expanded, setExpanded] = useState(() => new Set());
  const cellY = density === "compact" ? "py-2" : "py-3.5";
  const headCell = "whitespace-nowrap px-3 py-3 text-xs font-semibold uppercase tracking-wider text-muted xl:sticky xl:top-16 xl:z-10 xl:bg-tint xl:shadow-sm";

  const toggleExpanded = (id) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <>
      <ul aria-label="Products" className="divide-y divide-line lg:hidden">
        {rows.map((product) => (
          <li key={product.id} className="p-4">
            <div className="flex items-start gap-3">
              <ProductThumb
                url={thumbUrl(product)}
                alt=""
                className={cn(
                  "h-14 w-14 rounded-lg",
                  !product.isActive && "opacity-50",
                )}
              />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/products/${product.id}/edit`}
                  className="break-words font-semibold text-fg hover:text-primary"
                >
                  {product.name}
                </Link>
                <p className="truncate font-mono text-xs text-muted">
                  {product.sku}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <CategoryChip product={product} />
                  {product.isActive ? null : (
                    <span className="rounded-md bg-line/70 px-2 py-0.5 text-xs font-semibold text-muted">
                      Inactive
                    </span>
                  )}
                </div>
              </div>
              <Price product={product} />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <StockHealth product={product} />
              <StockCounts product={product} />
            </div>
            <div className="mt-3 border-t border-line pt-2">
              <RowActions
                product={product}
                busy={busyIds.has(product.id)}
                onView={onView}
                onActivate={onActivate}
                onDeactivate={onDeactivate}
              />
            </div>
          </li>
        ))}
      </ul>

      <div
        role="region"
        aria-label="Products"
        tabIndex={0}
        className="hidden overflow-x-auto lg:block xl:overflow-visible"
      >
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Products</caption>
          <thead className="border-b border-line bg-tint">
            <tr>
              <th scope="col" className="w-10 py-3 pl-4 pr-1 xl:sticky xl:top-16 xl:z-10 xl:bg-tint xl:shadow-sm">
                <span className="sr-only">Details</span>
              </th>
              <th scope="col" className={headCell}>
                Product
              </th>
              <th scope="col" className={cn(headCell, "hidden xl:table-cell")}>
                Category
              </th>
              <th scope="col" className={cn(headCell, "hidden 2xl:table-cell")}>
                Brand
              </th>
              <th scope="col" className={cn(headCell, "text-right")}>
                Price
              </th>
              <th scope="col" className={cn(headCell, "pl-6")}>
                Available stock
              </th>
              <th scope="col" className={cn(headCell, "hidden 2xl:table-cell")}>
                Status
              </th>
              <th scope="col" className={cn(headCell, "pr-5 text-right")}>
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((product) => {
              const isOpen = expanded.has(product.id);
              return (
                <Fragment key={product.id}>
                  <tr
                    onClick={(event) => {
                      if (!event.target.closest("a, button"))
                        toggleExpanded(product.id);
                    }}
                    className={cn(
                      "cursor-pointer transition-colors",
                      isOpen ? "bg-primary-soft/25" : "hover:bg-bg/70",
                      !product.isActive && "text-muted",
                    )}
                  >
                    <td className={cn("pl-4 pr-1", cellY)}>
                      <button
                        type="button"
                        onClick={() => toggleExpanded(product.id)}
                        aria-expanded={isOpen}
                        aria-label={`${isOpen ? "Hide" : "Show"} details for ${product.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-bg hover:text-fg"
                      >
                        <Icon
                          name="chevronRight"
                          className={cn(
                            "h-4 w-4 transition-transform",
                            isOpen && "rotate-90 text-primary",
                          )}
                        />
                      </button>
                    </td>
                    <td className={cn("w-2/5 max-w-0 px-3", cellY)}>
                      <div className="flex items-center gap-3">
                        <ProductThumb
                          url={thumbUrl(product)}
                          alt=""
                          className={cn(
                            "rounded-lg border border-line",
                            density === "compact" ? "h-9 w-9" : "h-11 w-11 2xl:h-14 2xl:w-14",
                            !product.isActive && "opacity-50",
                          )}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Link
                              href={`/products/${product.id}/edit`}
                              title={product.name}
                              className={cn(
                                "line-clamp-2 break-words font-semibold hover:text-primary hover:underline",
                                product.isActive ? "text-fg" : "text-muted",
                              )}
                            >
                              {product.name}
                            </Link>
                            {product.isFeatured ? (
                              <span className="shrink-0 rounded-full bg-warning-soft px-2 text-[10px] font-semibold text-warning">
                                Featured
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                            {product.isActive ? null : <span className="2xl:hidden"><ActiveBadge isActive={false} /></span>}
                            <span className="shrink-0 rounded bg-bg px-1.5 py-0.5 font-mono text-[11px]">{product.sku}</span>
                            {density === "compact" ? null : (
                              <span className="truncate">{productKindLabel(product)}</span>
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className={cn("hidden px-3 xl:table-cell", cellY)}>
                      <CategoryChip product={product} />
                    </td>
                    <td className={cn("hidden whitespace-nowrap px-3 2xl:table-cell", cellY)}>
                      {product.brand ?? <span className="text-muted">No brand</span>}
                    </td>
                    <td className={cn("px-3 text-right tabular-nums", cellY)}>
                      <Price product={product} />
                    </td>
                    <td className={cn("pl-6 pr-3", cellY)}>
                      <div className="w-36">
                        <StockMeter product={product} />
                        {density === "compact" ? null : (
                          <p className="mt-1">
                            <StockCounts product={product} />
                          </p>
                        )}
                      </div>
                    </td>
                    <td className={cn("hidden px-3 2xl:table-cell", cellY)}>
                      <ActiveBadge isActive={product.isActive} />
                    </td>
                    <td className={cn("pl-3 pr-5", cellY)}>
                      <RowActions
                        product={product}
                        busy={busyIds.has(product.id)}
                        onView={onView}
                        onActivate={onActivate}
                        onDeactivate={onDeactivate}
                      />
                    </td>
                  </tr>
                  {isOpen ? (
                    <tr className="bg-primary-soft/25">
                      <td colSpan={8} className="px-5 pb-4 pt-1">
                        <ProductDetails product={product} />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
