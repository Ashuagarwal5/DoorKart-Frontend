'use client';

import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { SelectField, TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { SearchInput } from '@/components/ui/search-input';
import { QueryView, TextSkeleton } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchProducts } from '@/services/api/admin-api';
import { getErrorMessage } from '@/services/api/api-error';
import { createManualReview } from '@/services/api/reviews-api';

import { StarPicker } from './star-rating';

/** Adds a review the shop entered or imported. It is saved for moderation, never published straight away. */
export function ManualReviewDialog({ open, onClose, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} wide title="Add a review" description="Saved as Needs approval. Approve it to publish.">
      <ManualReviewForm onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function ManualReviewForm({ onClose, onSaved }) {
  const toast = useToast();
  const ratingLabel = useId();
  const [search, setSearch] = useState('');
  const products = useApiQuery(`review-products:${search}`, () => fetchProducts({ search, page: 1, limit: 100 }));
  const [form, setForm] = useState({ productId: '', rating: 5, title: '', content: '', sourceLabel: '', origin: 'ADMIN_ENTERED' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const update = (changes) => setForm((old) => ({ ...old, ...changes }));

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createManualReview(form);
      toast.success('Review added. Approve it to publish.');
      onSaved();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <p className="flex items-start gap-2 rounded-lg bg-info-soft px-3 py-2 text-xs text-info">
        <Icon name="info" className="mt-0.5 h-4 w-4" />
        <span>Customers see it labelled as shop-entered or imported, with its source. It never gets a Verified purchase badge. Only add content you have permission to publish.</span>
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span aria-hidden="true" className="mb-1.5 block text-sm font-medium text-fg">Find a product</span>
          <SearchInput
            label="Find a product"
            placeholder="Type a product name"
            onSearch={(text) => {
              setSearch(text);
              update({ productId: '' });
            }}
            className="!max-w-none"
          />
        </div>
        <QueryView query={products} skeleton={<TextSkeleton lines={2} />}>
          {(data) => (
            <SelectField label="Product" required value={form.productId} onChange={(event) => update({ productId: event.target.value })}
              hint={data.items.length === 0 ? 'No products match that search.' : data.pagination.total > data.items.length ? `First ${data.items.length} of ${data.pagination.total}. Search to narrow down.` : undefined}>
              <option value="">Select a product</option>
              {data.items.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            </SelectField>
          )}
        </QueryView>
        <SelectField label="Origin" value={form.origin} onChange={(event) => update({ origin: event.target.value === 'IMPORTED' ? 'IMPORTED' : 'ADMIN_ENTERED' })}>
          <option value="ADMIN_ENTERED">Shop-entered review</option>
          <option value="IMPORTED">Imported review</option>
        </SelectField>
        <TextField label="Public source" hint="Shown to customers, e.g. In-store feedback card" required minLength={2} maxLength={200}
          value={form.sourceLabel} onChange={(event) => update({ sourceLabel: event.target.value })} />
      </div>

      <div>
        <span id={ratingLabel} className="mb-1.5 block text-sm font-medium text-fg">Rating</span>
        <StarPicker labelId={ratingLabel} value={form.rating} onChange={(rating) => update({ rating })} />
      </div>
      <TextField label="Title" required maxLength={120} value={form.title} onChange={(event) => update({ title: event.target.value })} />
      <TextArea label="Review" required rows={4} maxLength={10000} value={form.content} onChange={(event) => update({ content: event.target.value })} />

      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <ModalActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={!form.productId} loading={busy}>Add for approval</Button>
      </ModalActions>
    </form>
  );
}
