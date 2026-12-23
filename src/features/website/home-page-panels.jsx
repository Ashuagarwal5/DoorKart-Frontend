'use client';

import { Button } from '@/components/ui/button';
import { SelectField, TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Switch } from '@/components/ui/switch';
import { BUTTON_TARGETS, categoryOptions, chooseCategory, LIMITS, moveItem, removeItem, replaceItem, SECTIONS } from '@/features/website/home-page-model';
import { PictureField } from '@/features/website/picture-field';
import { cn } from '@/utils/cn';

const ICON_BUTTON = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-muted transition-colors hover:text-fg disabled:opacity-40';

function MoveButtons({ name, index, count, onMove, disabled }) {
  return (
    <>
      <button type="button" className={ICON_BUTTON} aria-label={`Move ${name} up`} disabled={disabled || index === 0} onClick={() => onMove(-1)}>
        <Icon name="chevronDown" className="h-4 w-4 rotate-180" />
      </button>
      <button type="button" className={ICON_BUTTON} aria-label={`Move ${name} down`} disabled={disabled || index === count - 1} onClick={() => onMove(1)}>
        <Icon name="chevronDown" className="h-4 w-4" />
      </button>
    </>
  );
}

function CategorySelect({ value, onChange, categories, taken = [], error, disabled, label = 'Category' }) {
  const chosen = categories.find((category) => category.id === value);
  return (
    <div className="space-y-1.5">
      <SelectField label={label} required value={value ?? ''} onChange={(event) => onChange(event.target.value)} error={error} disabled={disabled}>
        <option value="">Choose a category</option>
        {categoryOptions(categories, taken).map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </SelectField>
      {chosen && !chosen.isActive ? (
        <p className="flex items-center gap-1.5 text-xs text-warning">
          <Icon name="alert" className="h-3.5 w-3.5" /> This category is switched off, so the website leaves this out until it is on again.
        </p>
      ) : null}
    </div>
  );
}

function ButtonFields({ title, field, value, onChange, categories, errors, disabled }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label={`${title}: words`} required maxLength={LIMITS.button} value={value.label} onChange={(event) => onChange({ ...value, label: event.target.value })} error={errors[`${field}.label`]} disabled={disabled} />
      <SelectField
        label={`${title}: opens`}
        value={value.target}
        onChange={(event) => onChange({ ...value, target: event.target.value, categoryId: null })}
        disabled={disabled}>
        {BUTTON_TARGETS.map((target) => (
          <option key={target.value} value={target.value}>{target.label}</option>
        ))}
      </SelectField>
      {value.target === 'CATEGORY' ? (
        <div className="sm:col-start-2">
          <CategorySelect value={value.categoryId} onChange={(id) => onChange({ ...value, categoryId: id || null })} categories={categories} error={errors[`${field}.categoryId`]} disabled={disabled} />
        </div>
      ) : null}
    </div>
  );
}

export function BannerPanel({ value, onChange, categories, errors, disabled }) {
  const set = (change) => onChange({ ...value, ...change });
  return (
    <div className="space-y-5">
      <TextField label="Heading" required maxLength={LIMITS.heading} value={value.heading} onChange={(event) => set({ heading: event.target.value })} error={errors['content.banner.heading']} hint={`${value.heading.length} of ${LIMITS.heading} letters. Short headings look best.`} disabled={disabled} />
      <TextArea label="Text under the heading" rows={3} maxLength={LIMITS.bannerText} value={value.text} onChange={(event) => set({ text: event.target.value })} error={errors['content.banner.text']} disabled={disabled} />
      <ButtonFields title="Main button" field="content.banner.primaryButton" value={value.primaryButton} onChange={(primaryButton) => set({ primaryButton })} categories={categories} errors={errors} disabled={disabled} />
      <div className="space-y-4 rounded-xl border border-line p-4">
        <Switch
          label="Show a second button"
          checked={value.secondaryButton !== null}
          onChange={(event) => set({ secondaryButton: event.target.checked ? { label: 'Explore collections', target: 'CATEGORIES', categoryId: null } : null })}
          disabled={disabled}
        />
        {value.secondaryButton ? (
          <ButtonFields title="Second button" field="content.banner.secondaryButton" value={value.secondaryButton} onChange={(secondaryButton) => set({ secondaryButton })} categories={categories} errors={errors} disabled={disabled} />
        ) : null}
      </div>
      <PictureField
        label="Banner picture (optional)"
        hint="Without a picture, the banner shows your first three categories. A picture about 1200 × 900 px works best; keep important things away from the edges."
        value={value.image?.url ?? null}
        onChange={(url) => set({ image: url ? { url, altText: value.image?.altText ?? '' } : null })}
        error={errors['content.banner.image.url']}
        disabled={disabled}
      />
      {value.image ? (
        <TextField label="What the picture shows" maxLength={LIMITS.altText} placeholder="For example: Rakhi gift boxes on a table" hint="Read out to customers who cannot see the picture." value={value.image.altText} onChange={(event) => set({ image: { ...value.image, altText: event.target.value } })} disabled={disabled} />
      ) : null}
    </div>
  );
}

/** One collection or product row: its category, words, place in the list, and whatever `children` adds. */
function EntryCard({ name, item, index, items, setItems, field, categories, textLimit, errors, disabled, children }) {
  const set = (change) => setItems(replaceItem(items, index, change));
  const title = item.title.trim() || `${name} ${index + 1}`;
  return (
    <li className="space-y-4 rounded-xl border border-line p-4">
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{title}</h3>
        <MoveButtons name={title} index={index} count={items.length} onMove={(step) => setItems(moveItem(items, index, step))} disabled={disabled} />
        <button type="button" className={cn(ICON_BUTTON, 'hover:text-danger')} aria-label={`Remove ${title}`} disabled={disabled} onClick={() => setItems(removeItem(items, index))}>
          <Icon name="trash" className="h-4 w-4" />
        </button>
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <CategorySelect
          value={item.categoryId}
          onChange={(id) => set(chooseCategory(item, id, categories))}
          categories={categories}
          taken={items.filter((other) => other !== item).map((other) => other.categoryId)}
          error={errors[`${field}.${index}.categoryId`]}
          disabled={disabled}
        />
        <TextField label="Title" required maxLength={LIMITS.title} value={item.title} onChange={(event) => set({ title: event.target.value })} error={errors[`${field}.${index}.title`]} disabled={disabled} />
      </div>
      <TextField label="Short text (optional)" maxLength={textLimit} value={item.text} onChange={(event) => set({ text: event.target.value })} error={errors[`${field}.${index}.text`]} disabled={disabled} />
      {children?.(set)}
    </li>
  );
}

function AddButton({ children, isFull, limit, disabled, onClick }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button disabled={disabled || isFull} onClick={onClick}>
        <Icon name="plus" className="h-4 w-4" /> {children}
      </Button>
      <p className="text-xs text-muted">{isFull ? `${limit} is the most that fits. Remove one to add another.` : `Up to ${limit}.`}</p>
    </div>
  );
}

const Nothing = ({ children }) => <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{children}</p>;

export function CollectionsPanel({ value, onChange, categories, errors, disabled }) {
  const set = (change) => onChange({ ...value, ...change });
  const setItems = (items) => set({ items });
  return (
    <div className="space-y-5">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <TextField label="Section title" required maxLength={LIMITS.title} value={value.title} onChange={(event) => set({ title: event.target.value })} error={errors['content.collections.title']} disabled={disabled} />
        <TextField label="Text under it (optional)" maxLength={LIMITS.text} value={value.text} onChange={(event) => set({ text: event.target.value })} disabled={disabled} />
      </div>
      {value.items.length === 0 ? <Nothing>No collections yet, so the website leaves this section out.</Nothing> : null}
      <ul className="space-y-4">
        {value.items.map((item, index) => (
          <EntryCard key={index} name="Collection" item={item} index={index} items={value.items} setItems={setItems} field="content.collections.items" categories={categories} textLimit={LIMITS.cardText} errors={errors} disabled={disabled}>
            {(change) => (
              <PictureField
                label="Picture (optional)"
                hint="Without one, the website uses the category’s picture, or its newest product."
                value={item.imageUrl}
                onChange={(imageUrl) => change({ imageUrl })}
                error={errors[`content.collections.items.${index}.imageUrl`]}
                disabled={disabled}
              />
            )}
          </EntryCard>
        ))}
      </ul>
      <AddButton isFull={value.items.length >= LIMITS.collections} limit={LIMITS.collections} disabled={disabled} onClick={() => setItems([...value.items, { categoryId: '', title: '', text: '', imageUrl: null }])}>
        Add a collection
      </AddButton>
    </div>
  );
}

export function RowsPanel({ value, onChange, categories, errors, disabled }) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">Each row shows the newest products of one category, like “Fragrance corner”. A category without products is left out.</p>
      {value.length === 0 ? <Nothing>No product rows yet, so the website leaves this section out.</Nothing> : null}
      <ul className="space-y-4">
        {value.map((item, index) => (
          <EntryCard key={index} name="Row" item={item} index={index} items={value} setItems={onChange} field="content.rows" categories={categories} textLimit={LIMITS.text} errors={errors} disabled={disabled} />
        ))}
      </ul>
      <AddButton isFull={value.length >= LIMITS.rows} limit={LIMITS.rows} disabled={disabled} onClick={() => onChange([...value, { categoryId: '', title: '', text: '' }])}>
        Add a product row
      </AddButton>
    </div>
  );
}

export function SectionsPanel({ value, onChange, disabled }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Switch parts of the home page on or off, and move them up or down. The main banner always stays at the top.</p>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
        {value.map((section, index) => {
          const { label, text } = SECTIONS[section.key] ?? { label: section.key, text: '' };
          return (
            <li key={section.key} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
              <span className="w-5 shrink-0 text-sm text-muted">{index + 1}</span>
              <div className={cn('min-w-0 flex-1 basis-48', !section.visible && 'opacity-60')}>
                <p className="text-sm font-semibold text-fg">{label}</p>
                <p className="text-xs text-muted">{text}</p>
              </div>
              <div className="flex items-center gap-2">
                <MoveButtons name={label} index={index} count={value.length} onMove={(step) => onChange(moveItem(value, index, step))} disabled={disabled} />
                <Switch
                  label={<><span className="sr-only">Show {label}: </span><span className="inline-block w-12">{section.visible ? 'Shown' : 'Hidden'}</span></>}
                  checked={section.visible}
                  onChange={(event) => onChange(replaceItem(value, index, { visible: event.target.checked }))}
                  disabled={disabled}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
