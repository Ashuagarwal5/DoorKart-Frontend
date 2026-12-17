import { Suspense } from 'react';

import { PageSkeleton } from '@/components/ui/states';
import { RiderDetailPage } from '@/features/riders/rider-detail-page';

export const metadata = { title: 'Rider' };

export default function Page() {
  // The period shown is kept in the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RiderDetailPage />
    </Suspense>
  );
}
