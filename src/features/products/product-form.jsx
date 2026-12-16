"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  MediaFileInput,
  useMediaFacts,
  useMediaLibrary,
} from "@/components/products/media-manager";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icons";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { orderCategories } from "@/features/categories/category-tree";
import { createProduct, updateProduct } from "@/services/api/admin-api";
import { ApiError } from "@/services/api/api-error";
import { cn } from "@/utils/cn";
import { Checklist } from "./product-form-parts";
import { BasicsStep, MediaStep, PricingStep } from "./product-form-steps";
import {
  explainFailure,
  FIELD_LABELS,
  initialValues,
  pricingSummary,
  STEPS,
  stepForField,
  toCreateInput,
  toUpdateInput,
  validate,
} from "./product-form-model";
import { ProductPreview } from "./product-preview";
import { ProductSummary } from "./product-summary";
import { useProductDraft } from "./use-product-draft";

const SECTIONS = [
  { title: "Details", hint: "Name, category, description", icon: "edit" },
  { title: "Photos", hint: "Cover photo and gallery", icon: "image" },
  { title: "Pricing & stock", hint: "Price, stock, visibility", icon: "rupee" },
];
const timeFormatter = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
});

/** "12s ago", "3 min ago", or the time for anything older than an hour. Refreshes itself. */
function useTimeAgo(time) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!time) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, [time]);
  if (!time) return null;
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  return `at ${timeFormatter.format(time)}`;
}

function SectionHeading({ id, number, title, hint, ready }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-on-primary"
      >
        {number}
      </span>
      <div className="min-w-0">
        <h2 id={id} className="text-lg font-semibold text-fg">
          {title}
        </h2>
        <p className="text-sm text-muted">{hint}</p>
      </div>
      <span className={cn("ml-auto shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold", ready ? "bg-success-soft text-success" : "bg-warning-soft text-warning")}>
        {ready ? "Done" : "Needed"}
      </span>
    </div>
  );
}

/** The publish button and its menu of other ways to save. */
function PublishControl({ mode, isCombo, isSaving, isUploading, label }) {
  const [isOpen, setIsOpen] = useState(false);
  const root = useRef(null);
  useEffect(() => {
    if (!isOpen) return undefined;
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [isOpen]);

  const text =
    label ??
    (mode === "edit"
      ? "Save changes"
      : isCombo
        ? "Publish Combo"
        : "Publish Product");
  const shortText = mode === "edit" ? "Save" : "Publish";
  // Only creating has other ways to save; an edit keeps its own visibility switch.
  const options =
    mode === "create"
      ? [
          ...(!isCombo
            ? [
                {
                  value: "packs",
                  title: "Publish & add packs",
                  description: "Save, then set 3-pack or 10-pack prices.",
                },
              ]
            : []),
          {
            value: "another",
            title: "Publish & add another",
            description: "Save, then start a fresh form.",
          },
          {
            value: "hidden",
            title: "Save as hidden",
            description: "Keep it out of the store for now.",
          },
        ]
      : [];

  return (
    <div
      ref={root}
      className="relative flex"
      onKeyDown={(event) => event.key === "Escape" && setIsOpen(false)}
    >
      <Button
        type="submit"
        variant="primary"
        value="publish"
        loading={isSaving}
        disabled={isUploading}
        className={cn("whitespace-nowrap", options.length && "rounded-r-none")}
      >
        <span className="sm:hidden">{shortText}</span>
        <span className="hidden sm:inline">{text}</span>{" "}
        <Icon name="rocket" className="hidden h-4 w-4 sm:block" />
      </Button>
      {options.length ? (
        <>
          <button
            type="button"
            aria-label="More ways to save"
            aria-haspopup="menu"
            aria-expanded={isOpen}
            disabled={isSaving || isUploading}
            onClick={() => setIsOpen((open) => !open)}
            className="inline-flex min-h-10 items-center rounded-r-lg border-l border-white/25 bg-primary px-2.5 text-on-primary hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Icon name="chevronDown" className="h-4 w-4" />
          </button>
          {isOpen ? (
            <div
              role="menu"
              className="absolute bottom-full right-0 z-20 mb-2 w-64 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-lg"
            >
              {options.map((option) => (
                <button
                  key={option.value}
                  type="submit"
                  role="menuitem"
                  value={option.value}
                  onClick={() => setIsOpen(false)}
                  className="block w-full rounded-lg px-3 py-2 text-left hover:bg-bg"
                >
                  <span className="block text-sm font-semibold text-fg">
                    {option.title}
                  </span>
                  <span className="block text-xs text-muted">
                    {option.description}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/** The three parts of the page, always in view under the top bar. Pressing one scrolls to it. */
function SectionNav({ completed, goTo, disabled, kind, onKindChange }) {
  const done = completed.filter(Boolean).length;
  return (
    <nav
      aria-label="Product form sections"
      className="sticky top-16 z-10 -mx-4 border-b border-line bg-bg/95 px-4 py-2.5 backdrop-blur sm:-mx-5 sm:px-5"
    >
      <div
        className="flex items-center gap-2 overflow-x-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {onKindChange ? (
          <fieldset className="flex shrink-0 items-center gap-2 border-r border-line pr-3">
            <legend className="sr-only">Product type</legend>
            <span className="hidden text-sm font-medium text-fg lg:inline">I am adding</span>
            <div className="inline-flex rounded-xl border border-line bg-surface p-0.5">
              {[
                { value: "STANDARD", label: "A single product", hint: "Sold on its own, with optional quantity packs" },
                { value: "COMBO", label: "A combo pack", hint: "Several products sold together at one price" },
              ].map((option) => {
                const isOn = (option.value === "COMBO") === (kind === "COMBO");
                return (
                  <label key={option.value} title={option.hint} className={cn("cursor-pointer whitespace-nowrap rounded-lg px-3 py-1 text-sm font-medium transition-colors", isOn ? "bg-primary text-on-primary" : "text-muted hover:text-fg", disabled && "cursor-not-allowed opacity-60")}>
                    <input type="radio" name="product-kind" className="sr-only" checked={isOn} disabled={disabled} onChange={() => onKindChange(option.value)} />
                    {option.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : null}
        {SECTIONS.map((section, index) => (
          <button
            key={section.title}
            type="button"
            disabled={disabled}
            onClick={() => goTo(index)}
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-medium text-fg transition-colors hover:border-primary hover:text-primary"
          >
            <span
              className={cn(
                "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold",
                completed[index] ? "bg-success text-white" : "bg-bg text-muted",
              )}
            >
              {completed[index] ? (
                <Icon name="check" className="h-3 w-3" />
              ) : (
                index + 1
              )}
            </span>
            {section.title}
          </button>
        ))}
        <span className="ml-auto shrink-0 pl-3 text-xs text-muted">
          {done} of {SECTIONS.length} ready
        </span>
      </div>
    </nav>
  );
}

export function ProductForm({ categories, mode, product }) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState(() => initialValues(product));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isPristine, setIsPristine] = useState(true);
  const [isFullPreviewOpen, setIsFullPreviewOpen] = useState(false);
  const draft = useProductDraft(values, {
    enabled: mode === "create",
    isPristine,
  });
  const draftAge = useTimeAgo(draft.savedAt);
  const errorSummary = useRef(null);

  const set = (key, value) => {
    setIsPristine(false);
    setValues((current) => ({ ...current, [key]: value }));
  };
  const library = useMediaLibrary({
    value: values.media,
    update: (change) => {
      setIsPristine(false);
      setValues((current) => ({ ...current, media: change(current.media) }));
    },
    onUploadingChange: setIsUploading,
  });
  const facts = useMediaFacts(values.media);

  const showErrors = () =>
    requestAnimationFrame(() => errorSummary.current?.focus());
  // Everything is on one page, so "go to" means scroll there.
  const goTo = (step) => {
    setFormError(null);
    document
      .getElementById(`product-section-${step}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const saveDraft = () => {
    if (draft.saveNow()) toast.success("Draft saved in this browser.");
    else
      toast.error(
        draft.storedDraft
          ? "Restore or discard the earlier draft first."
          : "This browser could not keep a draft.",
      );
  };

  const submit = async (event) => {
    event.preventDefault();
    if (isSaving || isUploading) return;
    const intent = event.nativeEvent.submitter?.value ?? "publish";

    const toSave =
      intent === "hidden" ? { ...values, isActive: false } : values;
    const found = validate(toSave, mode);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) {
      const count = Object.keys(found).length;
      toast.error(`${count} thing${count === 1 ? '' : 's'} to fix before saving. See the list at the top.`);
      showErrors();
      return;
    }

    setIsSaving(true);
    try {
      if (mode === "edit") {
        const changes = toUpdateInput(toSave, product);
        if (Object.keys(changes).length === 0) {
          toast.success("Nothing was changed.");
          router.push("/products");
          return;
        }
        await updateProduct(product.id, changes);
        toast.success("Product updated.");
      } else {
        const created = await createProduct(toCreateInput(toSave));
        draft.clear();
        toast.success(
          intent === "hidden"
            ? "Product saved as hidden."
            : "Product published.",
        );
        if (intent === "packs" && toSave.kind === "STANDARD") {
          router.push("/products/" + created.id + "/edit");
          return;
        }
        if (intent === "another") {
          // Stay here with an empty form, ready for the next product.
          toast.success("Product published. Ready for the next one.");
          setValues(initialValues());
          setErrors({});
          setIsPristine(true);
          setIsSaving(false);
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
      }
      router.push("/products");
    } catch (error) {
      const failure = explainFailure(
        error instanceof ApiError
          ? error
          : new ApiError("SERVER_ERROR", "Something went wrong."),
      );
      setErrors(failure.fields);
      setFormError(failure.message);
      // Said as a message too, so a refusal (such as a SKU another product already has) is not missed.
      toast.error(
        failure.message ??
          Object.values(failure.fields)[0] ??
          "The product was not saved.",
      );
      setIsSaving(false);
      showErrors();
    }
  };

  if (categories.length === 0) {
    return (
      <Card>
        <p className="text-sm text-fg">
          A product needs a category, and there are none yet.{" "}
          <Link href="/categories" className="text-primary hover:underline">
            Create a category first
          </Link>
          .
        </p>
      </Card>
    );
  }

  const isCombo = values.kind === "COMBO";
  const pricing = pricingSummary(values);
  const category = categories.find((item) => item.id === values.categoryId);
  const categoryLabel =
    orderCategories(categories).find(
      (entry) => entry.category.id === values.categoryId,
    )?.label ?? null;
  const validation = validate(values, mode);
  const completed = STEPS.map(
    (step) => !step.fields.some((field) => validation[field]),
  );
  const allComplete = completed.every(Boolean);
  const errorEntries = Object.entries(errors);
  const isBusy = isSaving || isUploading;
  const sku = values.sku.trim();

  // What the preview's stock line shows: the opening stock while creating, the live balance when editing.
  const previewAvailable = isCombo
    ? null
    : mode === "edit"
      ? product.availableQuantity
      : /^\d+$/.test(values.openingStock.trim())
        ? Number(values.openingStock)
        : null;
  const lowStockThreshold = Number(values.lowStockThreshold) || 0;
  const previewProps = {
    values,
    pricing,
    categoryLabel,
    available: previewAvailable,
    lowStockThreshold,
  };

  const pictures = values.media.filter((item) => item.mediaType === "IMAGE");
  // One answer for the chips at the top and the checklist beside the form.
  const ready = [
    completed[0],
    completed[1] && (isCombo || pictures.length > 0),
    completed[2],
  ];
  const launchChecks = [
    {
      label: "Details",
      done: ready[0],
      status: ready[0] ? "Ready" : "Needed",
      onSelect: () => goTo(0),
    },
    {
      label: isCombo ? "Combo contents" : "Cover photo",
      done: ready[1],
      status:
        values.media.length > 0 ? `${values.media.length} added` : "Needed",
      onSelect: () => goTo(1),
    },
    {
      label: "Pricing & stock",
      done: ready[2],
      status: ready[2] ? "Ready" : "Needed",
      onSelect: () => goTo(2),
    },
  ];
  const stockNote = isCombo
    ? "Combo stock follows its contents: each order reserves the listed quantities."
    : previewAvailable === null
      ? null
      : previewAvailable > 0
        ? `${previewAvailable} unit${previewAvailable === 1 ? "" : "s"} ready on your shelf, so orders can be delivered right away${values.isFeatured ? " and it shows in Popular Products" : ""}.`
        : values.allowBackorder
          ? "No stock yet: customers can still order, and see “Ships after restock”."
          : "No stock yet: customers will see it as Sold out until you add stock.";

  const draftBadge =
    mode === "create" && draftAge ? (
      <span className="inline-flex items-center gap-1 rounded-full border border-success/25 bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success">
        <Icon name="check" className="h-3 w-3" /> Draft saved {draftAge}
      </span>
    ) : null;

  return (
    <form
      onSubmit={submit}
      // Enter in a text box would otherwise publish from any step.
      onKeyDown={(event) => {
        if (
          event.key === "Enter" &&
          event.target instanceof HTMLInputElement &&
          event.target.type !== "checkbox" &&
          event.target.type !== "radio"
        )
          event.preventDefault();
      }}
      noValidate
      className="space-y-6"
    >
      <MediaFileInput library={library} disabled={isSaving} />

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <Link
            href="/products"
            title="Back to products"
            aria-label="Back to products"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-muted hover:bg-tint hover:text-primary"
          >
            <Icon name="arrowLeft" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-fg">
                {mode === "edit" ? "Edit Product" : "Add New Product"}
              </h1>
              {sku && mode === "create" ? (
                <span className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted ring-1 ring-line">
                  {sku}
                </span>
              ) : null}
            </div>
            <p className="mt-1 hidden text-sm text-muted sm:block">
              {mode === "edit"
                ? "Change details, media, pricing and visibility. Customers see the changes once you save."
                : "Fill in the three parts below, then publish. Your work is saved in this browser as you go."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setIsFullPreviewOpen(true)}>
            <Icon name="eye" className="h-4 w-4" /> Full Preview
          </Button>
          {mode === "create" ? (
            <Button onClick={saveDraft} disabled={isBusy}>
              <Icon name="check" className="h-4 w-4 text-primary" />{" "}
              <span className="text-primary">Save Draft</span>
            </Button>
          ) : null}
        </div>
      </header>

      {draft.storedDraft ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-info/25 bg-info-soft px-4 py-3 text-sm text-fg"
        >
          <p>
            <strong>Unsaved draft found</strong> from{" "}
            {timeFormatter.format(draft.storedDraft.savedAt)}. Restore it to
            carry on, or discard it to start fresh.
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={draft.discard}>
              Discard
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                const restored = draft.restore();
                if (restored) {
                  setValues({ ...initialValues(), ...restored });
                  setIsPristine(false);
                }
              }}
            >
              Restore draft
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "edit" ? <ProductSummary product={product} /> : null}

      <SectionNav completed={ready} goTo={goTo} disabled={isBusy} kind={values.kind} onKindChange={mode === "create" ? (value) => set("kind", value) : undefined} />

      {formError || errorEntries.length > 0 ? (
        <div
          ref={errorSummary}
          tabIndex={-1}
          role="alert"
          className="rounded-xl border border-danger/25 bg-danger-soft p-4 text-sm text-danger"
        >
          <p className="font-semibold">
            {formError ?? "Check these details before saving"}
          </p>
          {errorEntries.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {errorEntries.map(([key, message]) => (
                <li key={key}>
                  <button
                    type="button"
                    className="text-left underline-offset-2 hover:underline"
                    onClick={() => goTo(stepForField(key))}
                  >
                    {FIELD_LABELS[key] ?? "Product details"}: {message}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-8">
          <fieldset disabled={isSaving} className="min-w-0 space-y-8">
            <section
              id="product-section-0"
              aria-labelledby="product-section-0-title"
              className="scroll-mt-36"
            >
              <SectionHeading
                id="product-section-0-title"
                number={1}
                ready={ready[0]}
                title="Details"
                hint="What customers see first: the name, where it belongs and what it is."
              />
              <BasicsStep
                values={values}
                set={set}
                errors={errors}
                mode={mode}
                product={product}
                categories={categories}
                categoryName={category?.name}
                disabled={isSaving}
              />
            </section>
            <section
              id="product-section-1"
              aria-labelledby="product-section-1-title"
              className="scroll-mt-36"
            >
              <SectionHeading
                id="product-section-1-title"
                number={2}
                ready={ready[1]}
                title="Photos"
                hint="The first picture is the cover shown in every list. Add a few more angles if you can."
              />
              <MediaStep
                values={values}
                set={set}
                errors={errors}
                disabled={isSaving}
                library={library}
                facts={facts}
              />
            </section>
            <section
              id="product-section-2"
              aria-labelledby="product-section-2-title"
              className="scroll-mt-36"
            >
              <SectionHeading
                id="product-section-2-title"
                number={3}
                ready={ready[2]}
                title="Pricing & stock"
                hint="What it costs, how many you have, and whether customers can see it."
              />
              <PricingStep
                values={values}
                set={set}
                errors={errors}
                mode={mode}
                product={product}
                pricing={pricing}
                disabled={isSaving}
              />
            </section>
          </fieldset>
        </div>

        <aside
          aria-label="Product preview and checks"
          className="space-y-4 xl:sticky xl:top-36"
        >
          <ProductPreview {...previewProps} variant="card" />
          <Checklist
            title="Before you publish"
            items={launchChecks}
            badge="percent"
            showProgress
            disabled={isBusy}
            footer="Everything is checked again by the server when you save."
          />
          {stockNote ? (
            <p className="flex gap-2 rounded-2xl border border-info/20 bg-info-soft/60 p-4 text-xs leading-relaxed text-fg">
              <Icon name="info" className="h-4 w-4 shrink-0 text-info" />
              <span>{stockNote}</span>
            </p>
          ) : null}
        </aside>
      </div>

      <div
        className={cn(
          "sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 sm:-mx-5 sm:px-5",
          mode === "create" && "-mb-6",
        )}
      >
        <div className="hidden min-w-0 flex-wrap items-center gap-x-4 gap-y-1 md:flex">
          <p className="text-sm font-medium text-fg">
            {ready.every(Boolean)
              ? "Ready to publish"
              : `${ready.filter(Boolean).length} of ${SECTIONS.length} parts ready`}
          </p>
          {draftBadge}
        </div>
        {/* Always in the page so screen readers hear it; shown when something is happening. */}
        <p
          role="status"
          className={
            isBusy ? "w-full text-xs text-muted md:order-last" : "sr-only"
          }
        >
          {isUploading
            ? "Media is uploading. Please wait."
            : isSaving
              ? "Saving your product…"
              : allComplete
                ? "Ready to publish."
                : "Fill in the parts marked Needed to publish."}
        </p>
        <div className="flex w-full items-center gap-2 md:ml-auto md:w-auto md:justify-end">
          <span className="hidden sm:block">
            <Button
              variant="ghost"
              onClick={() => router.push("/products")}
              disabled={isBusy}
            >
              Cancel
            </Button>
          </span>
          <span className="flex-1 md:hidden" />
          <PublishControl
            mode={mode}
            isCombo={isCombo}
            isSaving={isSaving}
            isUploading={isUploading}
          />
        </div>
      </div>

      <Modal
        open={isFullPreviewOpen}
        onClose={() => setIsFullPreviewOpen(false)}
        title="Full storefront preview"
        wide="xl"
      >
        <ProductPreview
          {...previewProps}
          variant="phone"
          initialView="mobile"
          large
        />
        <p className="mt-3 text-xs text-muted">
          Switch between the DoorKart app and the web storefront with the toggle
          above.
        </p>
      </Modal>
    </form>
  );
}
