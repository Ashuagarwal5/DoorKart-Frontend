'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { Icon } from '@/components/ui/icons';
import { cn } from '@/utils/cn';

const TABS = [
  { href: '/notifications', label: 'Overview', icon: 'dashboard', exact: true },
  { href: '/notifications/templates', label: 'Templates', icon: 'template' },
  { href: '/notifications/events', label: 'Events', icon: 'event' },
  { href: '/notifications/variables', label: 'Variables', icon: 'braces' },
  { href: '/notifications/history', label: 'History', icon: 'history' },
  { href: '/notifications/devices', label: 'Devices', icon: 'phone' },
  { href: '/notifications/firebase', label: 'Firebase', icon: 'settings' },
];

/** Section navigation shared by every notifications page. Scrolls sideways on narrow screens. */
export function NotificationsNav() {
  const pathname = usePathname();
  const strip = useRef(null);

  // On a phone the strip scrolls sideways: bring the current tab into view. Only the strip
  // moves, never the page.
  useEffect(() => {
    const nav = strip.current;
    const current = nav?.querySelector('[aria-current="page"]');
    if (nav && current) nav.scrollLeft = Math.max(0, current.offsetLeft - 16);
  }, [pathname]);

  return (
    <nav ref={strip} aria-label="Notifications sections" className="relative -mx-1 mb-5 overflow-x-auto px-1 pb-1">
      <div className="inline-flex min-w-full gap-1 rounded-xl border border-line bg-surface p-1 shadow-sm sm:min-w-0">
        {TABS.map((tab) => {
          const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                active ? 'bg-primary text-on-primary shadow-sm' : 'text-muted hover:bg-bg hover:text-fg'
              )}>
              <Icon name={tab.icon} className="h-4 w-4" />
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
