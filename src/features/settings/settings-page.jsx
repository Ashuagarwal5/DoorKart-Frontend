import Link from 'next/link';

import { buttonClass } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { AppSettings } from '@/features/settings/app-settings';

export function SettingsPage() {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Your shop's contact details, unconfirmed orders, returns, how customers sign in, the email server and reviews."
        actions={
          <Link className={buttonClass({ size: 'sm' })} href="/notifications/firebase">
            <Icon name="bell" className="h-4 w-4" /> Push notification settings
          </Link>
        }
      />
      <AppSettings />
    </>
  );
}
