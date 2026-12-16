import { Suspense } from 'react';

import { PageSkeleton } from '@/components/ui/states';
import { InventoryPage } from '@/features/inventory/inventory-page';

export const metadata = { title: 'Inventory' };

export default function Page() {
  // The page reads its filters from the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InventoryPage />
    </Suspense>
  );
}
