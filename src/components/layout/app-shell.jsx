'use client';

import Link from 'next/link';
import { MotionConfig } from 'framer-motion';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { canOpen, findCurrentNav, homeFor, isActiveRoute, isRider, navGroupsFor, SETTINGS_ITEM } from '@/components/layout/nav-items';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { Modal } from '@/components/ui/modal';
import { useAdmin } from '@/features/auth/auth-context';
import { useSignOut } from '@/features/auth/use-sign-out';
import { useSidebarStats } from '@/hooks/use-sidebar-stats';
import { useRouteScroll } from '@/hooks/use-route-scroll';
import { cn } from '@/utils/cn';

const ROLE_LABEL = { SUPER_ADMIN: 'Super admin', ADMIN: 'Admin', RIDER: 'Rider' };
const compactNumber = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

function initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts.at(-1)[0] : parts[0]?.slice(0, 2) ?? 'A').toUpperCase();
}

/** The count pill (or dot) a sidebar item carries, from live numbers only. */
function NavPill({ href, stats, active }) {
  const pill = 'min-w-6 rounded-full px-2 py-0.5 text-center text-[11px] font-bold';
  if (href === '/orders' && stats.newOrders > 0) {
    return <span aria-label={`${stats.newOrders} new orders waiting`} className={cn(pill, 'bg-warning-soft text-warning')}>{stats.newOrders}</span>;
  }
  if (href === '/products' && stats.products !== null) {
    return <span aria-label={`${stats.products} products`} className={cn(pill, active ? 'bg-surface text-primary' : 'bg-tint text-muted')}>{compactNumber.format(stats.products)}</span>;
  }
  if (href === '/inventory' && stats.lowStock > 0) {
    return <span aria-label={`${stats.lowStock} products low on stock`} className={cn(pill, 'bg-danger-soft text-danger')}>{stats.lowStock}</span>;
  }
  // New requests from customers come first: they wait for the shop's decision.
  if (href === '/returns' && stats.customerReturnRequests > 0) {
    const label = `${stats.customerReturnRequests} return request${stats.customerReturnRequests === 1 ? '' : 's'} from customers to review`;
    return <span aria-label={label} title={label} className={cn(pill, 'bg-primary text-on-primary')}>{stats.customerReturnRequests}</span>;
  }
  if (href === '/returns' && stats.openReturns > 0) {
    return <span aria-label={`${stats.openReturns} return or refund cases need attention`} className={cn(pill, 'bg-warning-soft text-warning')}>{stats.openReturns}</span>;
  }
  return null;
}

const NAV_ITEM = 'flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-sm transition-colors';

export function AppShell({ children }) {
  const pathname = usePathname();
  useRouteScroll(pathname);
  const admin = useAdmin();
  const router = useRouter();
  const rider = isRider(admin.role);
  const allowed = canOpen(admin.role, pathname);
  const { signOut, isSigningOut } = useSignOut();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const profileButton = useRef(null);
  const stats = useSidebarStats(pathname, !rider);

  // A page that is not for this role sends you to your own start page (the server refuses its data anyway).
  useEffect(() => {
    if (!allowed) router.replace(homeFor(admin.role));
  }, [allowed, admin.role, router]);
  const current = findCurrentNav(pathname);
  const startNavigation = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

  useEffect(() => {
    if (!profileOpen) return;
    const outside = (event) => {
      if (!profileRef.current?.contains(event.target)) setProfileOpen(false);
    };
    const escape = (event) => {
      if (event.key === 'Escape') { setProfileOpen(false); profileButton.current?.focus({ preventScroll: true }); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [profileOpen]);

  const navLink = (item) => {
    const active = isActiveRoute(pathname, item.href);
    return (
      <Link
        href={item.href}
        scroll={false}
        onNavigate={startNavigation}
        onClick={() => setIsDrawerOpen(false)}
        aria-current={active ? 'page' : undefined}
        className={cn(NAV_ITEM, active ? 'bg-primary font-semibold text-on-primary shadow-sm' : 'font-medium text-muted hover:bg-bg hover:text-fg')}>
        <Icon name={item.icon} />
        <span className="flex-1 truncate">{item.label}</span>
        <NavPill href={item.href} stats={stats} active={active} />
      </Link>
    );
  };

  const navigation = (
    <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-2 py-4">
      {navGroupsFor(admin.role).map((group) => {
        const { items } = group;
        return (
          <div key={group.label}>
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{group.label}</p>
            <ul className="space-y-1">
              {items.map((item) => <li key={item.href}>{navLink(item)}</li>)}
            </ul>
          </div>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="shrink-0 space-y-1 border-t border-line p-3">
      {rider ? null : navLink(SETTINGS_ITEM)}
      <button type="button" disabled={isSigningOut} onClick={signOut} className={cn(NAV_ITEM, 'font-medium text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-50')}>
        <Icon name="logout" />
        <span className="flex-1 text-left">{isSigningOut ? 'Signing out…' : 'Sign out'}</span>
      </button>
    </div>
  );

  const brand = (
    <Link href={homeFor(admin.role)} scroll={false} onNavigate={startNavigation} aria-label={rider ? 'DoorKart, my day' : 'DoorKart dashboard'} className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-mark.png" alt="" className="h-9 w-9 rounded-md" />
      <span>
        <span className="block text-base font-bold leading-tight text-fg">DoorKart</span>
        <span className="block text-xs font-medium text-muted">{rider ? 'Delivery' : 'Store admin'}</span>
      </span>
    </Link>
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen lg:pl-64 print:pl-0">
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-3">Skip to content</a>
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface lg:flex print:hidden">
          <div className="flex h-16 shrink-0 items-center border-b border-line px-4">{brand}</div>
          {navigation}
          {footer}
        </aside>
        <Modal open={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} title="DoorKart navigation">
          <div className="-mx-4 -my-2 flex flex-col">{navigation}{footer}</div>
        </Modal>
        <header data-admin-header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur sm:px-5 print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <Button size="icon" className="lg:hidden" aria-label="Open navigation" aria-expanded={isDrawerOpen} onClick={() => setIsDrawerOpen(true)}><Icon name="menu" /></Button>
            <nav aria-label="Breadcrumb" className="min-w-0">
              <ol className="flex min-w-0 items-center gap-2 text-sm text-muted">
                {current && <><li className="hidden sm:block">{current.group.label}</li><li aria-hidden="true" className="hidden sm:block">/</li></>}
                <li aria-current="page" className="truncate font-semibold text-fg">{current?.item.label ?? 'My profile'}</li>
              </ol>
            </nav>
          </div>
          <div ref={profileRef} className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setProfileOpen(false); }}>
            <button ref={profileButton} type="button" aria-expanded={profileOpen} aria-controls="profile-dropdown" onClick={() => setProfileOpen(!profileOpen)} className="flex items-center gap-2.5 rounded-xl p-1.5 text-left hover:bg-bg">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">{initials(admin.name)}</span>
              <span className="hidden sm:block"><span className="block text-sm font-semibold leading-tight">{admin.name}</span><span className="block text-xs text-muted">{ROLE_LABEL[admin.role]}</span></span>
              <Icon name="chevronDown" className="h-4 w-4 text-muted" /><span className="sr-only">Account options</span>
            </button>
            {profileOpen && (
              <div id="profile-dropdown" className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-line bg-surface p-2 shadow-xl">
                <p className="truncate border-b border-line px-3 py-3 text-xs text-muted">{admin.email}</p>
                <Link href="/profile" scroll={false} onNavigate={startNavigation} onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm hover:bg-bg"><Icon name="customers" />My profile</Link>
                {rider ? null : <Link href="/settings" scroll={false} onNavigate={startNavigation} onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm hover:bg-bg"><Icon name="settings" />Settings</Link>}
              </div>
            )}
          </div>
        </header>
        {/* Nothing of a page that is not for this role is shown while the redirect happens. */}
        <main id="main-content" tabIndex={-1} className="min-w-0 px-4 py-6 sm:px-5">{allowed ? children : null}</main>
      </div>
    </MotionConfig>
  );
}
