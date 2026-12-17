import { Suspense } from 'react';

import { PageSkeleton } from '@/components/ui/states';
import { EventsPage } from '@/features/notifications/events-page';

export const metadata = { title: 'Notification events' };

export default function Page() {
  // The page reads its filters from the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <EventsPage />
    </Suspense>
  );
}
