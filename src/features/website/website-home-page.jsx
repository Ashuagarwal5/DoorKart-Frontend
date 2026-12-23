'use client';

import { useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icons';
import { Modal } from '@/components/ui/modal';
import { PageHeader } from '@/components/ui/page-header';
import { FormSkeleton, QueryView } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { changedTabs, findProblems, mainCategories, tabOfField, TABS } from '@/features/website/home-page-model';
import { BannerPanel, CollectionsPanel, RowsPanel, SectionsPanel } from '@/features/website/home-page-panels';
import { HomePagePreview } from '@/features/website/home-page-preview';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchCategories, fetchHomePage, fetchProducts, saveHomePage } from '@/services/api/admin-api';
import { ApiError, describeApiError } from '@/services/api/api-error';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';

const PANELS = { banner: BannerPanel, collections: CollectionsPanel, rows: RowsPanel, sections: SectionsPanel };

/** Website home page: what customers see first on the DoorKart website. */
export function WebsiteHomePage() {
  const query = useApiQuery('website-home-page', async () => {
    const [page, categories] = await Promise.all([fetchHomePage(), fetchCategories()]);
    return { page, categories };
  });
  // Kept here, outside the editor that restarts with each saved version, so a save stays on the same tab.
  const [activeTab, setActiveTab] = useState('banner');

  return (
    <>
      <PageHeader title="Website home page" description="Choose what customers see first on the DoorKart website. Nothing changes there until you save." />
      <QueryView query={query} skeleton={<FormSkeleton fields={5} />}>
        {({ page, categories }) => (
          <Editor key={page.version} page={page} categories={categories} activeTab={activeTab} setActiveTab={setActiveTab} reload={query.reload} />
        )}
      </QueryView>
    </>
  );
}

/** The newest products of every category the preview draws, and the featured ones. The preview works without them too. */
function usePreviewProducts(content, categories) {
  const ids = [
    ...new Set([...mainCategories(categories).slice(0, 3).map((category) => category.id), ...content.collections.items.map((item) => item.categoryId), ...content.rows.map((row) => row.categoryId)]),
  ].filter(Boolean).sort();
  const newest = (filters) => fetchProducts({ isActive: true, limit: 4, sort: 'newest', ...filters }).catch(() => null);
  const query = useApiQuery(`website-preview:${ids.join()}`, async () => {
    const [featured, ...pages] = await Promise.all([newest({ featured: true }), ...ids.map((categoryId) => newest({ categoryId }))]);
    return { featured: featured?.items ?? [], productsOf: Object.fromEntries(ids.flatMap((id, index) => (pages[index] ? [[id, pages[index]]] : []))) };
  });
  // While products for a newly chosen category load, the ones already on screen stay.
  const [last, setLast] = useState({ featured: [], productsOf: {} });
  if (query.status === 'success' && query.data !== last) setLast(query.data);
  return last;
}

function Editor({ page, categories, activeTab, setActiveTab, reload }) {
  const toast = useToast();
  const saved = page.content ?? page.standard;
  const [draft, setDraft] = useState(saved);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isOutdated, setIsOutdated] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const { featured, productsOf } = usePreviewProducts(draft, categories);
  const phone = useRef(null);

  /** Opens a tab and brings the part it edits into view on the phone beside it. */
  const openTab = (id) => {
    setActiveTab(id);
    const part = { collections: 'COLLECTIONS', rows: 'ROWS' }[id];
    const target = part ? phone.current?.querySelector(`[data-section="${part}"]`) : null;
    phone.current?.scrollTo({ top: target ? target.offsetTop - 12 : 0, behavior: 'smooth' });
  };

  const changed = changedTabs(saved, draft);
  const hasChanges = changed.length > 0;
  const showProblems = (problems) => {
    setErrors(problems);
    setFormError('Please check the highlighted fields before saving. Your changes have been kept.');
    const tabs = Object.keys(problems).map(tabOfField).filter(Boolean);
    if (tabs.length > 0 && !tabs.includes(activeTab)) openTab(tabs[0]);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (isSaving || !hasChanges) return;
    const problems = findProblems(draft);
    if (Object.keys(problems).length > 0) {
      showProblems(problems);
      return;
    }
    setErrors({});
    setFormError(null);
    setIsSaving(true);
    try {
      await saveHomePage(page.version, draft);
      toast.success('Home page saved. The website shows it in a minute or two.');
      // Stays locked until the saved version is loaded and this editor starts again with it.
      reload();
    } catch (error) {
      const apiError = error instanceof ApiError ? error : new ApiError('SERVER_ERROR', 'Something went wrong.');
      if (apiError.code === 'VALIDATION_ERROR' && Object.keys(apiError.fieldErrors).length > 0) showProblems(apiError.fieldErrors);
      else setFormError(describeApiError(apiError));
      setIsOutdated(apiError.code === 'HOME_PAGE_CHANGED');
      setIsSaving(false);
    }
  };

  const discard = () => {
    setDraft(saved);
    setErrors({});
    setFormError(null);
  };

  const Panel = PANELS[activeTab];
  const preview = { content: draft, categories, featured, productsOf };

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <form onSubmit={submit} noValidate className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
          <p className="min-w-0 text-muted">
            {page.content ? (
              <>Showing <strong className="text-fg">your own home page</strong>, last changed {formatDateTime(page.updatedAt)}{page.updatedBy ? ` by ${page.updatedBy}` : ''}.</>
            ) : (
              <>The website shows its <strong className="text-fg">standard home page</strong>. Change anything below to make it your own.</>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setIsPreviewOpen(true)}><Icon name="eye" className="h-4 w-4" /> Preview</Button>
            {page.content ? <Button size="sm" variant="ghost" disabled={isSaving} onClick={() => setIsResetting(true)}>Use the standard page</Button> : null}
          </div>
        </div>

        <nav aria-label="Parts of the home page" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {TABS.map(({ id, label, icon }) => {
            const active = id === activeTab;
            const invalid = Object.keys(errors).some((field) => tabOfField(field) === id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => openTab(id)}
                className={cn('flex min-h-11 items-center gap-2 rounded-xl border bg-surface px-3 text-left text-sm font-semibold transition-colors', active ? 'border-primary bg-primary-soft/40 text-primary' : 'border-line text-fg hover:border-primary/40')}>
                <Icon name={icon} className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
                {invalid ? <span className="text-xs text-danger">Check</span> : changed.includes(id) ? <span className="h-2 w-2 shrink-0 rounded-full bg-primary"><span className="sr-only">Changed</span></span> : null}
              </button>
            );
          })}
        </nav>

        {formError ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
            <p className="min-w-0 flex-1">{formError}</p>
            {isOutdated ? <Button size="sm" onClick={reload}>Load the latest version</Button> : null}
          </div>
        ) : null}

        <section aria-label={TABS.find((tab) => tab.id === activeTab).label} className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
          <Panel value={draft[activeTab]} onChange={(value) => setDraft((current) => ({ ...current, [activeTab]: value }))} categories={categories} errors={errors} disabled={isSaving} />
        </section>

        {hasChanges ? (
          <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-surface p-3 shadow-lg">
            <p className="min-w-0 flex-1 text-sm text-fg">
              <strong>Not saved yet</strong>
              <span className="hidden text-muted sm:inline">: {TABS.filter((tab) => changed.includes(tab.id)).map((tab) => tab.label).join(', ')}</span>
            </p>
            <Button disabled={isSaving} onClick={discard}>Discard</Button>
            <Button type="submit" variant="primary" loading={isSaving}>Save</Button>
          </div>
        ) : null}
      </form>

      <aside aria-label="Phone preview" className="hidden xl:sticky xl:top-24 xl:block">
        <p className="mb-2 text-sm font-semibold text-fg">On a phone</p>
        <div ref={phone} className="relative max-h-[calc(100dvh-11rem)] overflow-y-auto rounded-[1.5rem] border-[6px] border-slate-800">
          <HomePagePreview {...preview} />
        </div>
        <p className="mt-2 text-xs text-muted">A simplified picture with your unsaved changes. Sizes and pictures can differ a little on the website.</p>
      </aside>

      <Modal open={isPreviewOpen} onClose={() => setIsPreviewOpen(false)} wide="xl" title="Preview" description="A simplified picture with your unsaved changes. Sizes and pictures can differ a little on the website.">
        <div className="hidden overflow-hidden rounded-xl border border-line md:block"><HomePagePreview {...preview} wide /></div>
        <div className="mx-auto max-w-sm overflow-hidden rounded-xl border border-line md:hidden"><HomePagePreview {...preview} /></div>
      </Modal>

      <ConfirmDialog
        open={isResetting}
        onClose={() => setIsResetting(false)}
        title="Use the standard home page?"
        confirmLabel="Use the standard page"
        tone="danger"
        onConfirm={async () => {
          await saveHomePage(page.version, null);
          toast.success('The website goes back to its standard home page in a minute or two.');
          reload();
        }}>
        <p>Your own banner, collections, product rows and section order are removed from the website. This cannot be undone.</p>
        <p>Products, categories and orders are not touched.</p>
      </ConfirmDialog>
    </div>
  );
}
