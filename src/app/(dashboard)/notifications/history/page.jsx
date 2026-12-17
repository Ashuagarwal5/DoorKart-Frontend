import { Suspense } from 'react';

import { PageSkeleton } from '@/components/ui/states';
import { HistoryPage } from '@/features/notifications/history-page';

export const metadata = { title: 'Notification history' };

export default function Page() {
  // The page reads its filters from the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HistoryPage />
    </Suspense>
  );
}
