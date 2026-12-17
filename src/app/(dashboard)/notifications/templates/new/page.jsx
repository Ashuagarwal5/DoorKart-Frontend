import { Suspense } from 'react';

import { FormSkeleton } from '@/components/ui/states';
import { NewTemplatePage } from '@/features/notifications/template-pages';

export const metadata = { title: 'New template' };

export default function Page() {
  // The page reads ?event= from the URL, which Next requires to sit inside Suspense.
  return (
    <Suspense fallback={<FormSkeleton />}>
      <NewTemplatePage />
    </Suspense>
  );
}
