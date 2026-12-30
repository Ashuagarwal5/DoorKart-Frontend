'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Modal, ModalActions } from '@/components/ui/modal';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { setCategoryReplacement } from '@/services/api/admin-api';
import { getErrorMessage } from '@/services/api/api-error';

import { DayChoice } from './day-choice';
import { dayError } from './product-form-model';

/** Sets the replacement promise of every product in a category, and in the categories below it, at once. */
export function CategoryReplacementDialog({ open, onClose, categories, onSaved }) {
  return (
    <Modal open={open} onClose={onClose} wide title="Set replacement for a whole category" description="For every product in the category and the categories below it.">
      <CategoryReplacementForm onClose={onClose} categories={categories} onSaved={onSaved} />
    </Modal>
  );
}

function CategoryReplacementForm({ onClose, categories, onSaved }) {
  const toast = useToast();
  const [categoryId, setCategoryId] = useState('');
  const [isReplaceable, setIsReplaceable] = useState(true);
  const [days, setDays] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (categoryId === '') return setError('Choose a category.');
    const problem = isReplaceable ? dayError(days) : undefined;
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const { products } = await setCategoryReplacement({ categoryId, isReplaceable, replacementWindowDays: isReplaceable && days.trim() !== '' ? Number(days) : null });
      toast.success(`${products} ${products === 1 ? 'product' : 'products'} updated.`);
      onSaved();
      onClose();
    } catch (failure) {
      setError(getErrorMessage(failure));
      setBusy(false);
    }
    return undefined;
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Dropdown label="Category" value={categoryId} onChange={setCategoryId} options={[{ value: '', label: 'Choose a category' }, ...categories]} />
      <Switch checked={isReplaceable} onChange={(event) => setIsReplaceable(event.target.checked)} disabled={busy} label={isReplaceable ? 'Faulty items are replaced' : 'No replacement promise'} />
      {isReplaceable ? <DayChoice label="Ask for a replacement within" name="Replacement days" value={days} onChange={setDays} disabled={busy} /> : null}
      <p className="text-xs text-muted">Orders already placed keep the terms they were bought with. You can still change single products afterwards.</p>
      {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
      <ModalActions>
        <Button type="button" onClick={onClose} disabled={busy}>Not now</Button>
        <Button type="submit" variant="primary" loading={busy}>Update products</Button>
      </ModalActions>
    </form>
  );
}
