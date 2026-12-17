'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard } from '@/components/ui/stat-card';
import { CardsSkeleton, QueryView, Skeleton } from '@/components/ui/states';
import { useAdmin } from '@/features/auth/auth-context';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchNotificationEvents, fetchNotificationHistory, fetchNotificationOverview, fetchProviderConfig } from '@/services/api/notifications-api';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';

import { historyHref, NotificationStatusBadge, STATUS_HINT } from './labels';
import { NotificationsNav } from './notifications-nav';

export function NotificationsOverviewPage() {
  const router = useRouter();
  const admin = useAdmin();
  const query = useApiQuery('notification-overview', fetchNotificationOverview);
  const events = useApiQuery('notification-events', fetchNotificationEvents);

  return (
    <>
      <PageHeader title="Notifications" description="Push messages and the customer inbox for order, payment, return, account and review events." />
      <NotificationsNav />
      <QueryView query={query} skeleton={<CardsSkeleton count={4} />}>
        {(data) => {
          const week = data.last7Days;
          const waiting = week.PENDING + week.PROCESSING + data.queuedEvents;
          return (
            <div className="space-y-4">
              {admin.role === 'SUPER_ADMIN' ? <SuperAdminSetup overview={data} events={events} /> : <SetupCard overview={data} events={events} />}

              <section aria-labelledby="activity-heading">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="activity-heading" className="text-[15px] font-bold text-fg">Last 7 days</h2>
                  <Link href="/notifications/history" className="text-xs font-semibold text-primary hover:underline">Open history</Link>
                </div>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <StatCard label="Sent to FCM" icon="send" tone="success" value={week.SENT} onClick={() => router.push(historyHref({ status: 'SENT', last7: true }))} />
                  <StatCard label="Failed" icon="alert" tone="warning" value={week.FAILED} onClick={() => router.push(historyHref({ status: 'FAILED', last7: true }))} />
                  <StatCard label="Skipped" icon="eyeOff" tone="neutral" value={week.SKIPPED} onClick={() => router.push(historyHref({ status: 'SKIPPED', last7: true }))} />
                  <StatCard label="Waiting to send" icon="clock" value={waiting} onClick={() => router.push(historyHref({ status: 'PENDING' }))} />
                </div>
                {week.FAILED > 0 ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning-soft px-4 py-2.5">
                    <p className="flex items-center gap-2 text-sm text-fg">
                      <Icon name="alert" className="h-4 w-4 text-warning" />
                      {week.FAILED} {week.FAILED === 1 ? 'notification' : 'notifications'} failed this week. Each can be retried from its details.
                    </p>
                    <Link href={historyHref({ status: 'FAILED', last7: true })} className={buttonClass({ size: 'sm' })}>Review failures</Link>
                  </div>
                ) : null}
                <p className="mt-2 flex items-start gap-2 text-xs text-muted">
                  <Icon name="info" className="mt-0.5 h-3.5 w-3.5" />
                  <span>{STATUS_HINT} Skipped means there was no device to send to, or push was off; the inbox still gets it.</span>
                </p>
              </section>

              <RecentNotifications />
            </div>
          );
        }}
      </QueryView>
    </>
  );
}

/** One numbered step: a circle that turns into a tick, what is true now, and the next action. */
function Step({ number, title, done, loading, text, action, waiting = false }) {
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-surface p-3">
      <span
        aria-hidden="true"
        className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold', done ? 'bg-success text-white' : 'bg-primary-soft text-primary')}>
        {done ? <Icon name="check" className="h-4 w-4" /> : number}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <p className="flex flex-wrap items-center gap-2 font-semibold text-fg">
            {title}
            {loading ? null : done ? <Badge tone="success">Done</Badge> : waiting ? <Badge>Waiting</Badge> : <Badge tone="warning">To do</Badge>}
          </p>
          {loading ? <Skeleton className="mt-1.5 h-3.5 w-4/5" /> : <p className="text-sm text-muted">{text}</p>}
        </div>
        {action ? <div className="mt-auto">{action}</div> : null}
      </div>
    </li>
  );
}

const stepLink = (href, label, primary) => (
  <Link href={href} className={buttonClass({ size: 'sm', variant: primary ? 'primary' : 'secondary' })}>{label}</Link>
);

/**
 * What still stands between the shop and customers getting notifications. Firebase is its own
 * component because only a super admin may read the connection.
 */
function SuperAdminSetup({ overview, events }) {
  const provider = useApiQuery('notification-provider', fetchProviderConfig);
  return <SetupCard overview={overview} events={events} provider={provider} />;
}

function SetupCard({ overview, events, provider }) {
  const [expanded, setExpanded] = useState(false);
  const loaded = events.status === 'success';
  const on = loaded ? events.data.filter((event) => event.isEnabled) : [];
  const covered = on.filter((event) => event.templates.some((template) => template.isEnabled)).length;
  const templatesDone = loaded && on.length > 0 && covered === on.length;
  const devicesDone = overview.activeDevices > 0;

  let templatesText = `${covered} of ${on.length} events that are on have a template. The rest send nothing.`;
  if (events.status === 'error') templatesText = 'Could not load the events.';
  else if (on.length === 0) templatesText = 'Every event is turned off.';
  else if (templatesDone) templatesText = `All ${on.length} events that are on have a template.`;

  const firebaseDone = provider?.status === 'success' && provider.data.configured && provider.data.isEnabled;
  const allDone = templatesDone && devicesDone && (provider ? firebaseDone : true);

  if (allDone && !expanded) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-success/30 bg-success-soft px-4 py-3">
        <p className="flex items-center gap-2 text-sm text-fg">
          <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-success text-white"><Icon name="check" className="h-3.5 w-3.5" /></span>
          <span><strong>Notifications are set up.</strong> {on.length} events have a template and {overview.activeDevices} {overview.activeDevices === 1 ? 'device' : 'devices'} can receive push.</span>
        </p>
        <button type="button" onClick={() => setExpanded(true)} className="text-xs font-semibold text-primary hover:underline">Show setup steps</button>
      </div>
    );
  }

  let templatesAction = stepLink('/notifications/events?filter=silent', 'See events without one', true);
  if (templatesDone) templatesAction = stepLink('/notifications/templates', 'View templates');
  else if (covered === 0) templatesAction = stepLink('/notifications/templates/new', 'Create first template', true);

  return (
    <section aria-labelledby="setup-heading" className="rounded-2xl border border-line bg-tint/60 p-4 shadow-sm">
      <div className="mb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="setup-heading" className="text-[15px] font-bold text-fg">Getting notifications to customers</h2>
          {allDone ? <button type="button" onClick={() => setExpanded(false)} className="text-xs font-semibold text-primary hover:underline">Hide steps</button> : null}
        </div>
        <p className="text-sm text-muted">Three things have to be in place. This card shrinks to one line once they are.</p>
      </div>
      <ol className="grid gap-3 lg:grid-cols-3">
        {provider ? <FirebaseStep query={provider} /> : <ManagedFirebaseStep />}
        <Step number={2} title="Write the messages" done={templatesDone} loading={events.status === 'loading'} text={templatesText} action={templatesAction} />
        <Step
          number={3}
          title="Customers allow notifications"
          done={devicesDone}
          waiting
          text={
            devicesDone
              ? `${overview.activeDevices} ${overview.activeDevices === 1 ? 'device' : 'devices'} can receive push messages.`
              : 'Happens in the Android app when a customer signs in and allows notifications. Until then only the in-app inbox gets messages.'
          }
          action={stepLink('/notifications/devices', 'View devices')}
        />
      </ol>
    </section>
  );
}

function FirebaseStep({ query }) {
  const config = query.status === 'success' ? query.data : null;
  const done = Boolean(config?.configured && config.isEnabled);
  let text = 'Could not load the connection.';
  if (config && !config.configured) text = 'Add the Firebase service account so the server is allowed to send push messages.';
  else if (config && !config.isEnabled) text = `Credentials are saved for ${config.projectId}, but push is turned off.`;
  else if (config) text = `Connected to ${config.projectId}.${config.lastTestAt ? ` Last test ${config.lastTestOk ? 'passed' : 'failed'} ${formatDateTime(config.lastTestAt)}.` : ''}`;
  return (
    <Step
      number={1}
      title="Connect Firebase"
      done={done}
      loading={query.status === 'loading'}
      text={text}
      action={stepLink('/notifications/firebase', done ? 'Manage' : config?.configured ? 'Turn on push' : 'Connect Firebase', !done)}
    />
  );
}

function ManagedFirebaseStep() {
  return (
    <li className="flex gap-3 rounded-xl border border-line bg-surface p-3">
      <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-bg text-sm font-bold text-muted">1</span>
      <div className="min-w-0">
        <p className="font-semibold text-fg">Connect Firebase</p>
        <p className="text-sm text-muted">Set up by a super admin. Ask one if push messages are not arriving.</p>
      </div>
    </li>
  );
}

const ago = (iso) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  return formatDateTime(iso);
};

/** The latest few notifications, so the page shows what actually went out. */
function RecentNotifications() {
  const query = useApiQuery('notification-recent', () => fetchNotificationHistory({ page: 1, limit: 5 }));
  return (
    <section aria-labelledby="recent-heading" className="rounded-2xl border border-line bg-surface shadow-sm">
      <div className="flex items-center justify-between gap-2 rounded-t-2xl border-b border-line bg-tint px-4 py-2.5">
        <h2 id="recent-heading" className="text-[15px] font-bold text-fg">Recent notifications</h2>
        <Link href="/notifications/history" className="text-xs font-semibold text-primary hover:underline">See all</Link>
      </div>
      <QueryView query={query} skeleton={<div className="space-y-2 p-4">{[0, 1, 2].map((row) => <Skeleton key={row} className="h-9 w-full" />)}</div>}>
        {(data) =>
          data.items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">Nothing has been sent yet. Notifications show up here as soon as an event with an enabled template happens.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.items.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                  <NotificationStatusBadge status={item.status} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg" title={item.title}>{item.title}</span>
                  <span className="truncate text-xs text-muted">{item.account.fullName ?? item.account.email}</span>
                  <span className="whitespace-nowrap text-xs text-muted">{ago(item.createdAt)}</span>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
    </section>
  );
}
