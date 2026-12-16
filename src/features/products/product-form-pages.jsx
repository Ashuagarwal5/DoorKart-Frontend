'use client';

import { useParams } from 'next/navigation';

import { QueryView, Skeleton } from '@/components/ui/states';
import { PackManager } from './pack-manager';
import { ProductForm } from '@/features/products/product-form';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchCategories, fetchProduct } from '@/services/api/admin-api';

/** The form's outline while the product and categories load. */
function FormSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      <div className="space-y-2"><Skeleton className="h-4 w-40" /><Skeleton className="h-8 w-64" /></div>
      <Skeleton className="h-24 rounded-2xl" />
      <Skeleton className="h-20 rounded-2xl" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5"><Skeleton className="h-40 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></div>
        <Skeleton className="hidden h-[32rem] rounded-2xl xl:block" />
      </div>
    </div>
  );
}

export function NewProductPage() {
  const categories = useApiQuery('categories', fetchCategories);

  return (
    <QueryView query={categories} skeleton={<FormSkeleton />}>{(list) => <ProductForm mode="create" categories={list} />}</QueryView>
  );
}

export function EditProductPage() {
  const { id } = useParams();
  const product = useApiQuery(`product:${id}`, () => fetchProduct(id));
  const categories = useApiQuery('categories', fetchCategories);

  return (
    <>
      <QueryView query={product} skeleton={<FormSkeleton />}>
        {(loadedProduct) => (
          <QueryView query={categories} skeleton={<FormSkeleton />}>
            {(list) => (
              // Keyed by the product's last change, so the form restarts from fresh data.
              <div className="space-y-6"><ProductForm key={loadedProduct.updatedAt} mode="edit" product={loadedProduct} categories={list} /><div id="quantity-packs" className="scroll-mt-36"><PackManager product={loadedProduct} onSaved={product.reload}/></div></div>
            )}
          </QueryView>
        )}
      </QueryView>
    </>
  );
}
