'use client';

import { useState } from 'react';

import { ProductThumb } from '@/components/products/product-thumb';
import { Button } from '@/components/ui/button';
import { TextField, controlClass } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { QueryView, TextSkeleton } from '@/components/ui/states';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchProducts } from '@/services/api/admin-api';
import { cn } from '@/utils/cn';

const thumbUrl = (product) => product.images?.find((media) => media.mediaType === 'IMAGE')?.url;

export function ComboEditor({ value, onChange, disabled }) {
  const [search, setSearch] = useState('');
  const query = useApiQuery(`components:${search}`, () => fetchProducts({ search, kind: 'STANDARD', limit: 20 }));
  const setQuantity = (productId, quantity) => onChange(value.map((item) => (item.productId === productId ? { ...item, quantity } : item)));

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Choose at least two different products. Quantities are physical units per combo; stock is shared with individual purchases.</p>

      {value.length ? (
        <ul aria-label="Products in this combo" className="divide-y divide-line rounded-xl border border-line">
          {value.map((item) => (
            <li key={item.productId} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <p className="min-w-0 flex-1 basis-40 break-words text-sm font-semibold text-fg">{item.productName}</p>
              <div className="flex items-center gap-1.5">
                <Button size="icon" aria-label={`One fewer ${item.productName}`} disabled={disabled || item.quantity <= 1} onClick={() => setQuantity(item.productId, item.quantity - 1)}>
                  <Icon name="minus" className="h-4 w-4" />
                </Button>
                <input type="number" min={1} max={10000} step={1} aria-label={`Quantity of ${item.productName}`} value={item.quantity} disabled={disabled} onChange={(event) => setQuantity(item.productId, Number(event.target.value))} className={cn(controlClass(false), 'min-h-10 max-w-20 text-center')} />
                <Button size="icon" aria-label={`One more ${item.productName}`} disabled={disabled || item.quantity >= 10000} onClick={() => setQuantity(item.productId, item.quantity + 1)}>
                  <Icon name="plus" className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="ghost" aria-label={`Remove ${item.productName}`} disabled={disabled} onClick={() => onChange(value.filter((entry) => entry.productId !== item.productId))}>
                  <Icon name="trash" className="h-4 w-4 text-danger" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-muted">No products added yet.</p>
      )}

      <TextField label="Find a component product" type="search" placeholder="Search by name or SKU…" value={search} onChange={(event) => setSearch(event.target.value)} disabled={disabled} />
      <QueryView query={query} skeleton={<TextSkeleton />}>
        {(data) => {
          const matches = data.items.filter((product) => !value.some((item) => item.productId === product.id));
          return (
            <div className="space-y-2">
              {matches.length ? (
                <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-bg/50">
                  {matches.map((product) => (
                    <li key={product.id} className="flex items-center gap-3 p-3">
                      <ProductThumb url={thumbUrl(product)} alt="" />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block break-words font-medium text-fg">{product.name}</span>
                        <span className="block text-xs text-muted">{product.sku} · {product.availableQuantity} available{product.isActive ? '' : ' · Inactive'}</span>
                      </span>
                      <Button size="sm" aria-label={`Add ${product.name}`} disabled={disabled || value.length >= 30} onClick={() => onChange([...value, { productId: product.id, productName: product.name, quantity: 1 }])}>Add</Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">No matching products.</p>
              )}
              <p className="text-xs text-muted">Showing up to 20 matches. Search by name or SKU to find other products.</p>
            </div>
          );
        }}
      </QueryView>
    </div>
  );
}
