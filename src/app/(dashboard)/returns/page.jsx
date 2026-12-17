import { Suspense } from 'react';

import { PageSkeleton } from '@/components/ui/states';
import { ReturnsPage } from '@/features/returns/returns-page';

export const metadata = { title: 'Returns & refunds' };

export default function Page() {
  // The page reads its filters from the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReturnsPage />
    </Suspense>
  );
}
