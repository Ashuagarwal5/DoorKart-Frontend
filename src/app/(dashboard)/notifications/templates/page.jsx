import { Suspense } from 'react';

import { PageSkeleton } from '@/components/ui/states';
import { TemplatesPage } from '@/features/notifications/templates-page';

export const metadata = { title: 'Notification templates' };

export default function Page() {
  // The page reads its filters from the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TemplatesPage />
    </Suspense>
  );
}
