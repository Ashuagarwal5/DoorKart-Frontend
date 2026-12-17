'use client';

import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CheckboxField, TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, FormSkeleton, QueryView } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { useAdmin } from '@/features/auth/auth-context';
import { useApiQuery } from '@/hooks/use-api-query';
import { getErrorMessage } from '@/services/api/api-error';
import {
  fetchProviderConfig,
  saveProviderCredentials,
  setProviderEnabled,
  testProviderConnection,
} from '@/services/api/notifications-api';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';

import { connectionState } from './labels';
import { NotificationsNav } from './notifications-nav';

export function FirebasePage() {
  const admin = useAdmin();
  return (
    <>
      <PageHeader title="Firebase" description="Connect Firebase Cloud Messaging so the shop can send push notifications." />
      <NotificationsNav />
      {admin.role === 'SUPER_ADMIN' ? (
        <FirebaseSettings />
      ) : (
        <EmptyState icon="staff" title="Super admins only" message="Only a super admin can view or change the Firebase connection." />
      )}
    </>
  );
}

function FirebaseSettings() {
  const query = useApiQuery('notification-provider', fetchProviderConfig);
  return <QueryView query={query} skeleton={<FormSkeleton />}>{(config) => <ProviderPanel config={config} onChanged={query.reload} />}</QueryView>;
}

const STATE_ICON = { success: 'check', warning: 'power', neutral: 'settings' };
const STATE_STYLE = { success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning', neutral: 'bg-bg text-muted' };

function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="break-words text-sm text-fg">{children}</dd>
    </div>
  );
}

function ProviderPanel({ config, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const state = connectionState(config);

  async function run(kind, work, success) {
    setBusy(kind);
    try {
      await work();
      toast.success(success);
      onChanged();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      {!config.secretsKeyConfigured ? (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning">
          <Icon name="alert" className="mt-0.5 h-4 w-4" />
          <span>The server has no SECRETS_KEY, so credentials cannot be stored. Run “npm run secrets:key” in the Backend folder and restart the API.</span>
        </p>
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="rounded-2xl border border-line bg-surface shadow-sm">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', STATE_STYLE[state.tone])}>
              <Icon name={STATE_ICON[state.tone]} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-bold text-fg">Connection</h2>
                <Badge tone={state.tone}>{state.label}</Badge>
              </div>
              <p className="text-sm text-muted">{state.text}</p>
            </div>
          </div>
          {!config.configured ? (
            <div className="space-y-3 p-4 text-sm">
              <p className="text-fg">Push messages need a Firebase project. The shop’s Android app is built with that same project, so the server and the app can talk to each other.</p>
              <ul className="space-y-1.5 text-muted">
                <li className="flex items-start gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 text-success" />The in-app inbox already works without this.</li>
                <li className="flex items-start gap-2"><Icon name="key" className="mt-0.5 h-4 w-4 text-primary" />Add the service account on the right. It is checked with Google before it is saved.</li>
                <li className="flex items-start gap-2"><Icon name="power" className="mt-0.5 h-4 w-4 text-primary" />Then turn push on here and send a test from a template.</li>
              </ul>
            </div>
          ) : (
          <div className="space-y-4 p-4">
            <dl className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
              <Fact label="Project">{config.projectId ?? '—'}</Fact>
              <Fact label="Service account">{config.clientEmail ?? '—'}</Fact>
              <Fact label="Key ID">{config.privateKeyIdSuffix ? <span className="font-mono text-xs">…{config.privateKeyIdSuffix}</span> : '—'}</Fact>
              <Fact label="Last success">{config.lastSuccessAt ? formatDateTime(config.lastSuccessAt) : '—'}</Fact>
              <Fact label="Last test">
                {config.lastTestAt ? (
                  <>
                    <span className={config.lastTestOk ? 'text-success' : 'text-danger'}>{config.lastTestOk ? 'Passed' : 'Failed'}</span> · {formatDateTime(config.lastTestAt)}
                    {config.lastTestMessage ? <span className="block text-xs text-muted">{config.lastTestMessage}</span> : null}
                  </>
                ) : '—'}
              </Fact>
              <Fact label="Last failure">
                {config.lastFailureAt ? (
                  <>
                    {formatDateTime(config.lastFailureAt)}
                    {config.lastFailureMessage ? <span className="block text-xs text-muted">{config.lastFailureMessage}</span> : null}
                  </>
                ) : '—'}
              </Fact>
            </dl>
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Button disabled={!config.configured || busy !== null} loading={busy === 'test'} onClick={() => run('test', testProviderConnection, 'Connection test finished.')}>
                <Icon name="refresh" className="h-4 w-4" /> Test connection
              </Button>
              <Button
                variant={config.isEnabled ? 'secondary' : 'primary'}
                className={config.isEnabled ? '!text-danger' : undefined}
                disabled={!config.configured || busy !== null}
                loading={busy === 'toggle'}
                onClick={() => run('toggle', () => setProviderEnabled(!config.isEnabled), config.isEnabled ? 'Push notifications turned off.' : 'Push notifications turned on.')}>
                <Icon name="power" className="h-4 w-4" />
                {config.isEnabled ? 'Turn off push notifications' : 'Turn on push notifications'}
              </Button>
            </div>
            <p className="flex items-start gap-2 text-xs text-muted">
              <Icon name="info" className="mt-0.5 h-3.5 w-3.5" />
              <span>While push is off, the customer inbox still receives notifications. The Android app also needs its own Firebase configuration file at build time; this page only gives the server permission to send.</span>
            </p>
          </div>
          )}
        </section>

        <CredentialsForm config={config} onSaved={onChanged} />
      </div>
    </div>
  );
}

function CredentialsForm({ config, onSaved }) {
  const toast = useToast();
  const [projectId, setProjectId] = useState('');
  const [json, setJson] = useState('');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await saveProviderCredentials({ projectId: projectId.trim(), serviceAccountJson: json, confirmReplace });
      toast.success('Credentials verified with Google and saved.');
      // The secret never stays in the page after it is sent.
      setJson('');
      setConfirmReplace(false);
      onSaved();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={config.configured ? 'Replace credentials' : 'Add credentials'}>
      <form className="space-y-4" onSubmit={submit} autoComplete="off">
        <ol className="list-decimal space-y-0.5 pl-5 text-xs text-muted">
          <li>In the Firebase console open Project settings → Service accounts.</li>
          <li>Press Generate new private key and download the JSON file.</li>
          <li>Paste the whole file below. It is checked with Google, stored encrypted, and never shown again.</li>
        </ol>
        <TextField label="Firebase project ID" required autoComplete="off" value={projectId} onChange={(e) => setProjectId(e.target.value)} />
        <TextArea
          label="Service account JSON"
          required
          rows={7}
          spellCheck={false}
          autoComplete="off"
          value={json}
          onChange={(e) => setJson(e.target.value)}
          placeholder='{ "type": "service_account", … }'
        />
        {config.configured ? (
          <CheckboxField
            label="Replace the saved credentials"
            hint="The current key keeps working until the new one is accepted by Google."
            checked={confirmReplace}
            onChange={(e) => setConfirmReplace(e.target.checked)}
          />
        ) : null}
        {error ? <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p> : null}
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={busy} disabled={!config.secretsKeyConfigured || (config.configured && !confirmReplace)}>
            <Icon name="check" className="h-4 w-4" /> Verify and save
          </Button>
        </div>
      </form>
    </Card>
  );
}
