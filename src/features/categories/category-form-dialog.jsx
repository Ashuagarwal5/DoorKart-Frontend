'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { SelectField, TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Modal, ModalActions } from '@/components/ui/modal';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { createCategory, updateCategory } from '@/services/api/admin-api';
import { ApiError, describeApiError } from '@/services/api/api-error';
import { buildTree, flattenTree, MAX_DEPTH, PATH_SEPARATOR, subtreeHeight } from '@/features/categories/category-tree';
import { cn } from '@/utils/cn';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function CategoryFormDialog({ open, formKey = 0, category, defaultParentId, categories, onClose, onSaved }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={category ? 'Edit category' : defaultParentId ? 'Add subcategory' : 'Add category'}
      description="Categories can sit inside each other, as deep as you need: Stationery › Colors › Wax Color.">
      <CategoryForm key={formKey} category={category} defaultParentId={defaultParentId} categories={categories} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

/** How the category's tile will look, so a wrong picture address is caught before saving. */
function ImagePreview({ url }) {
  const [failedUrl, setFailedUrl] = useState(null);
  const usable = /^https?:\/\/\S+$/i.test(url) && failedUrl !== url;
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-bg text-muted">
        {usable ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="Category picture preview" onError={() => setFailedUrl(url)} className="h-full w-full object-cover" />
        ) : (
          <Icon name="image" />
        )}
      </span>
      <p role="status" className={cn('text-xs', failedUrl === url && url ? 'text-warning' : 'text-muted')}>
        {failedUrl === url && url ? 'This picture could not be loaded. Check the address.' : 'Preview of the picture customers see.'}
      </p>
    </div>
  );
}

function CategoryForm({ category, defaultParentId, categories, onClose, onSaved }) {
  const toast = useToast();
  const [name, setName] = useState(category?.name ?? '');
  const [slug, setSlug] = useState(category?.slug ?? '');
  const [description, setDescription] = useState(category?.description ?? '');
  const [imageUrl, setImageUrl] = useState(category?.imageUrl ?? '');
  const [displayOrder, setDisplayOrder] = useState(String(category?.displayOrder ?? 0));
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [parentId, setParentId] = useState(category?.parentId ?? defaultParentId ?? '');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Where this category may go: anywhere except inside itself, and not so deep that its own subcategories pass the limit.
  const nodes = flattenTree(buildTree(categories));
  const self = category ? nodes.find((node) => node.category.id === category.id) : null;
  const blocked = new Set(self ? flattenTree([self]).map((node) => node.category.id) : []);
  const below = self ? subtreeHeight(self) : 1;
  const parentNodes = nodes.filter((node) => !blocked.has(node.category.id) && node.depth + below <= MAX_DEPTH);
  const chosenParent = nodes.find((node) => node.category.id === parentId) ?? null;
  const resultPath = [...(chosenParent ? chosenParent.path : []), name.trim() || 'New category'];

  const submit = async (event, addInside = false) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }

    const found = {};
    if (name.trim() === '') found['name'] = 'Enter the category name.';
    if (slug.trim() !== '' && !SLUG_PATTERN.test(slug.trim())) {
      found['slug'] = 'Use lower-case letters, digits and single dashes.';
    }
    if (imageUrl.trim() !== '' && !/^https?:\/\/\S+$/i.test(imageUrl.trim())) {
      found['imageUrl'] = 'Enter a full web address starting with http:// or https://.';
    }
    if (!/^\d+$/.test(displayOrder.trim()) || Number(displayOrder) > 100_000) {
      found['displayOrder'] = 'Enter a whole number, 0 or more.';
    }
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) {
      return;
    }

    const next = {
      name: name.trim(),
      slug: slug.trim(),
      description: description.trim() || null,
      imageUrl: imageUrl.trim() || null,
      displayOrder: Number(displayOrder),
      isActive,
      parentId: parentId || null,
    };

    // Editing sends only what changed; creating sends everything.
    const changes = {};
    if (category) {
      if (next.name !== category.name) changes.name = next.name;
      if (next.slug && next.slug !== category.slug) changes.slug = next.slug;
      if (next.description !== category.description) changes.description = next.description;
      if (next.imageUrl !== category.imageUrl) changes.imageUrl = next.imageUrl;
      if (next.displayOrder !== category.displayOrder) changes.displayOrder = next.displayOrder;
      if (next.isActive !== category.isActive) changes.isActive = next.isActive;
      if (next.parentId !== category.parentId) changes.parentId = next.parentId;
      if (Object.keys(changes).length === 0) {
        onClose();
        return;
      }
    }
    setIsSaving(true);
    try {
      if (category) {
        await updateCategory(category.id, changes);
        toast.success('Category updated.');
      } else {
        const saved = await createCategory({ ...next, slug: next.slug || undefined });
        toast.success(addInside ? `Created ${saved.name}. Add one inside it.` : 'Category created.');
        onSaved(saved, { addInside });
        if (!addInside) onClose();
        return;
      }
      onSaved();
      onClose();
    } catch (error) {
      const apiError = error instanceof ApiError ? error : new ApiError('SERVER_ERROR', 'Something went wrong.');
      if (apiError.code === 'VALIDATION_ERROR' && Object.keys(apiError.fieldErrors).length > 0) {
        setErrors(apiError.fieldErrors);
      } else if (apiError.code === 'DUPLICATE_SLUG') {
        setErrors({ slug: apiError.message });
      } else if (['INVALID_PARENT', 'CATEGORY_TOO_DEEP', 'PARENT_INACTIVE'].includes(apiError.code)) {
        setErrors({ parentId: apiError.message });
      } else {
        setFormError(describeApiError(apiError));
      }
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError ? (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          {formError}
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
      <TextField label="Name" required autoFocus value={name} onChange={(e) => setName(e.target.value)} error={errors['name']} maxLength={100} disabled={isSaving} />
      <SelectField
        label="Inside category"
        hint="Leave empty for a main category, or pick where this one should sit."
        value={parentId}
        onChange={(e) => setParentId(e.target.value)}
        error={errors['parentId']}
        disabled={isSaving}>
        <option value="">None (main category)</option>
        {parentNodes.map((node) => (
          <option key={node.category.id} value={node.category.id}>
            {node.path.join(PATH_SEPARATOR)}
            {node.category.isActive ? '' : ' (inactive)'}
          </option>
        ))}
      </SelectField>
      </div>
      <div className="rounded-xl border border-line bg-bg px-4 py-3" aria-live="polite">
        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-muted">
          Customers will see it as · Level {resultPath.length}
        </p>
        <ol className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm">
          {resultPath.map((part, index) => (
            <li key={index} className="flex items-center gap-1.5">
              {index > 0 ? <Icon name="chevronRight" className="h-3.5 w-3.5 text-muted" /> : null}
              <span className={cn('rounded-md px-2 py-0.5', index === resultPath.length - 1 ? 'bg-primary-soft font-semibold text-primary' : 'bg-surface text-fg')}>{part}</span>
            </li>
          ))}
        </ol>
        {category && self && self.children.length > 0 ? (
          <p className="mt-2 text-xs text-muted">Its {flattenTree(self.children).length} subcategories move with it.</p>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
      <TextField
        label="Slug"
        hint={category ? 'Used in the category’s web address.' : 'Optional. Leave blank to build it from the name.'}
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
        error={errors['slug']}
        maxLength={100}
        disabled={isSaving}
      />
      <TextField
        label="Display order"
        inputMode="numeric"
        hint="Categories are shown from the lowest number to the highest."
        value={displayOrder}
        onChange={(e) => setDisplayOrder(e.target.value)}
        error={errors['displayOrder']}
        disabled={isSaving}
      />
      </div>
      <TextArea label="Description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} error={errors['description']} maxLength={500} disabled={isSaving} />
      <TextField label="Image address" type="url" placeholder="https://…" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} error={errors['imageUrl']} disabled={isSaving} />
      <ImagePreview url={imageUrl.trim()} />
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
        <p className="min-w-0 flex-1 text-xs text-muted">An inactive category, everything inside it and their products are hidden from customers.</p>
        <Switch label="Active" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} disabled={isSaving} />
      </div>
      <ModalActions>
        <Button onClick={onClose} disabled={isSaving}>
          Cancel
        </Button>
        {category ? null : (
          <Button onClick={(event) => submit(event, true)} disabled={isSaving || resultPath.length >= MAX_DEPTH}>
            Create and add inside it
          </Button>
        )}
        <Button type="submit" variant="primary" loading={isSaving}>
          {category ? 'Save changes' : 'Create category'}
        </Button>
      </ModalActions>
    </form>
  );
}
