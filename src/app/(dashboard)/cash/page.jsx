import { Suspense } from 'react';

import { PageSkeleton } from '@/components/ui/states';
import { DailyCashPage } from '@/features/cash/daily-cash-page';

export const metadata = { title: 'Daily cash' };

export default function Page() {
  // The day shown is kept in the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DailyCashPage />
    </Suspense>
  );
}
