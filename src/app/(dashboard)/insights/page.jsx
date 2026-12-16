import { Suspense } from 'react';

import { PageSkeleton } from '@/components/ui/states';
import { InsightsPage } from '@/features/insights/insights-page';

export const metadata = { title: 'Insights' };

export default function Page() {
  // The page reads its filters from the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InsightsPage />
    </Suspense>
  );
}
