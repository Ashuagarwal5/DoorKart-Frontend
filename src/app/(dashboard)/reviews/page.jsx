import { Suspense } from 'react';

import { PageSkeleton } from '@/components/ui/states';
import { ReviewsPage } from '@/features/reviews/reviews-page';

export const metadata = { title: 'Reviews' };

export default function Page() {
  // The page reads its filters from the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReviewsPage />
    </Suspense>
  );
}
