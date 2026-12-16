import { Suspense } from 'react';

import { PageSkeleton } from '@/components/ui/states';
import { ProductsPage } from '@/features/products/products-page';

export const metadata = { title: 'Products' };

export default function Page() {
  // The page reads its filters from the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProductsPage />
    </Suspense>
  );
}
