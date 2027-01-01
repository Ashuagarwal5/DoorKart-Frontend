'use client';

import { useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SelectField, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { QueryView, FormSkeleton } from '@/components/ui/states';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/toast';
import { useAdmin } from '@/features/auth/auth-context';
import { useSectionScroll } from '@/hooks/use-section-scroll';
import { useApiQuery } from '@/hooks/use-api-query';
import { fetchSettings, saveSettings, sendTestEmail } from '@/services/api/admin-api';
import { ApiError, describeApiError } from '@/services/api/api-error';
import { cn } from '@/utils/cn';

/**
 * How each settings group is shown. The fields themselves come from the server, so a new setting there
 * appears here without any change to this screen; a group the screen does not know is listed last.
 */
const GROUP_META = {
  shop: { icon: 'location', title: 'Shop details' },
  orders: { icon: 'orders', title: 'Orders' },
  delivery: { icon: 'delivery', title: 'Delivery' },
  returns: { icon: 'returns', title: 'Returns' },
  app: { icon: 'phone', title: 'Customer app' },
  signin: { icon: 'lock', title: 'Customer sign-in' },
  email: { icon: 'send', title: 'Email server' },
  google: { icon: 'key', title: 'Google sign-in' },
  reviews: { icon: 'star', title: 'Reviews' },
};
const GROUP_ORDER = ['shop', 'orders', 'delivery', 'returns', 'app', 'signin', 'email', 'google', 'reviews'];
const STATUS_TONE = { success: 'text-success', warning: 'text-warning', danger: 'text-danger', neutral: 'text-muted' };

/** Common providers: filling host, port and SSL is where most setups go wrong. */
const SMTP_PRESETS = [
  { label: 'Gmail', host: 'smtp.gmail.com', port: '587', secure: 'false' },
  { label: 'Brevo', host: 'smtp-relay.brevo.com', port: '587', secure: 'false' },
  { label: 'Zoho (India)', host: 'smtp.zoho.in', port: '465', secure: 'true' },
];

/**
 * The shop's sign-in, email, review and contact settings. Secrets are write-only: the server never sends
 * them back, so a secret box starts empty and only a typed value is sent.
 */
export function AppSettings() {
  const admin = useAdmin();

  if (admin.role !== 'SUPER_ADMIN') {
    return (
      <Card title="Store settings">
        <p className="flex items-center gap-2 text-sm text-muted">
          <Icon name="lock" className="h-4 w-4" /> Only a super admin can view or change these settings.
        </p>
      </Card>
    );
  }

  return <SettingsQuery />;
}

function SettingsQuery() {
  const query = useApiQuery('settings', () => fetchSettings());
  // Kept here, outside the form that restarts with each saved version, so a save stays on the same group.
  const [activeGroup, setActiveGroup] = useState(null);
  return (
    <QueryView query={query} skeleton={<FormSkeleton />}>
      {(view) => <SettingsForm key={JSON.stringify(view)} view={view} onSaved={query.reload} activeGroup={activeGroup} setActiveGroup={setActiveGroup} />}
    </QueryView>
  );
}

function initialState(view) {
  const values = {};
  for (const group of view.groups) {
    for (const setting of group.settings) {
      if (!setting.secret) values[setting.key] = setting.value ?? '';
    }
  }
  return { values, secrets: {}, removed: new Set() };
}

function orderedGroups(groups) {
  const rank = (id) => (GROUP_ORDER.includes(id) ? GROUP_ORDER.indexOf(id) : GROUP_ORDER.length);
  return [...groups].sort((a, b) => rank(a.id) - rank(b.id));
}

const filled = (value) => typeof value === 'string' && value.trim() !== '';

/** One short line per group saying where it stands, from what is on screen now (email: from what is saved). */
function groupStatus(group, values, view) {
  const on = (key) => values[key] === 'true';
  switch (group.id) {
    case 'shop': {
      const count = group.settings.filter((setting) => filled(values[setting.key])).length;
      const ready = (filled(values['shop.phone']) || filled(values['shop.whatsapp'])) && filled(values['shop.privacyPolicyUrl']);
      return { text: `${count} of ${group.settings.length} filled`, tone: ready ? 'success' : 'warning' };
    }
    case 'signin': {
      const email = on('auth.emailEnabled');
      const google = on('auth.googleEnabled');
      if (!email && !google) return { text: 'No sign-in method is on', tone: 'danger' };
      if (email && !view.smtpConfigured) return { text: 'Email codes need the email server', tone: 'warning' };
      if (google && !filled(values['google.webClientId'])) return { text: 'Google needs a client ID', tone: 'warning' };
      return { text: email && google ? 'Email code and Google' : email ? 'Email code only' : 'Google only', tone: 'success' };
    }
    case 'email':
      return view.smtpConfigured ? { text: 'Configured', tone: 'success' } : { text: 'Not set up', tone: 'warning' };
    case 'google':
      if (filled(values['google.webClientId'])) return { text: 'Web client ID saved', tone: 'success' };
      return on('auth.googleEnabled') ? { text: 'Web client ID missing', tone: 'warning' } : { text: 'Not set up', tone: 'neutral' };
    case 'orders':
      return on('orders.autoCancelEnabled')
        ? { text: `Unconfirmed orders cancelled after ${values['orders.autoCancelHours'] || '48'} h`, tone: 'success' }
        : { text: 'Unconfirmed orders are never cancelled automatically', tone: 'warning' };
    case 'delivery': {
      const code = { OPTIONAL: 'Code optional', REQUIRED: 'Code required' }[values['delivery.verificationMode']] ?? 'Code off';
      const openBox = on('delivery.openBoxEnabled');
      return { text: `${code}, open-box ${openBox ? 'on' : 'off'}`, tone: openBox || code !== 'Code off' ? 'success' : 'neutral' };
    }
    case 'returns': {
      const returns = on('returns.customerRequestsEnabled');
      const replacements = on('replacements.customerRequestsEnabled') ? 'replacements on' : 'replacements off';
      return returns
        ? { text: `Returns on, ${replacements}`, tone: 'success' }
        : { text: `Returns off, ${replacements}`, tone: 'neutral' };
    }
    case 'app':
      return filled(values['app.customerMinVersion'])
        ? { text: `Apps older than ${values['app.customerMinVersion']} must update`, tone: 'warning' }
        : { text: 'Every app version can be used', tone: 'neutral' };
    case 'reviews':
      if (!on('reviews.enabled')) return { text: 'Off', tone: 'neutral' };
      return { text: on('reviews.requireApproval') ? 'On, approved by you first' : 'On, published straight away', tone: 'success' };
    default:
      return null;
  }
}

function SettingsForm({ view, onSaved, activeGroup: chosenGroup, setActiveGroup }) {
  const toast = useToast();
  const groups = orderedGroups(view.groups);
  const [state, setState] = useState(() => initialState(view));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const activeGroup = chosenGroup ?? groups[0]?.id ?? '';
  const section = useRef(null);
  useSectionScroll(activeGroup, section);
  const saved = initialState(view);
  const all = groups.flatMap((group) => group.settings);

  /** Only what the admin actually changed. */
  const changes = () => {
    const result = {};
    for (const setting of all) {
      if (setting.secret) {
        if (state.removed.has(setting.key)) result[setting.key] = null;
        else if ((state.secrets[setting.key] ?? '') !== '') result[setting.key] = state.secrets[setting.key] ?? null;
      } else if ((state.values[setting.key] ?? '') !== (saved.values[setting.key] ?? '')) {
        result[setting.key] = state.values[setting.key] ?? '';
      }
    }
    return result;
  };
  const pending = changes();
  const changedCount = Object.keys(pending).length;
  const hasChanges = changedCount > 0;
  const changedGroups = groups.filter((group) => group.settings.some((setting) => Object.hasOwn(pending, setting.key)));
  const setValue = (key, value) => setState((current) => ({ ...current, values: { ...current.values, [key]: value } }));
  const discard = () => {
    setState(initialState(view));
    setErrors({});
    setFormError(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (isSaving || !hasChanges) return;
    setIsSaving(true);
    setErrors({});
    setFormError(null);
    try {
      await saveSettings(pending);
      toast.success('Settings saved.');
      onSaved();
    } catch (error) {
      const apiError = error instanceof ApiError ? error : new ApiError('SERVER_ERROR', 'Something went wrong.');
      if (apiError.code === 'VALIDATION_ERROR' && Object.keys(apiError.fieldErrors).length > 0) {
        setErrors(apiError.fieldErrors);
        setFormError('Please check the highlighted fields before saving. Your changes have been kept.');
        const invalidGroup = groups.find((group) => group.settings.some((setting) => apiError.fieldErrors[setting.key]));
        if (invalidGroup) setActiveGroup(invalidGroup.id);
      } else {
        setFormError(describeApiError(apiError));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const group = groups.find((entry) => entry.id === activeGroup) ?? groups[0];

  return (
    <div className="space-y-4">
      {!view.secretsKeyConfigured ? (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
          <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            The server has no <code>SECRETS_KEY</code>, so an SMTP password cannot be saved and customers cannot sign in with an
            email code yet. In the Backend folder run <code>npm run secrets:key</code>, put the line it prints into{' '}
            <code>Backend/.env</code>, and restart the API.
          </span>
        </p>
      ) : null}

      <div ref={section} className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <nav aria-label="Settings groups" className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:sticky lg:top-24 lg:grid-cols-1">
          {groups.map((entry) => {
            const meta = GROUP_META[entry.id] ?? { icon: 'settings', title: entry.title };
            const status = groupStatus(entry, state.values, view);
            const changed = entry.settings.filter((setting) => Object.hasOwn(pending, setting.key)).length;
            const invalid = entry.settings.some((setting) => errors[setting.key]);
            const active = entry.id === group?.id;
            return (
              <button
                key={entry.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveGroup(entry.id)}
                className={cn(
                  'flex items-center gap-3 rounded-xl border bg-surface px-3 py-2.5 text-left transition-colors',
                  active ? 'border-primary bg-primary-soft/40 shadow-sm' : 'border-line hover:border-primary/40 hover:bg-bg'
                )}>
                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', active ? 'bg-primary text-on-primary' : 'bg-bg text-muted')}>
                  <Icon name={meta.icon} className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-fg">{meta.title}</span>
                  {invalid ? (
                    <span className="block truncate text-xs font-medium text-danger">Fix the marked fields</span>
                  ) : status ? (
                    <span className={cn('block truncate text-xs', STATUS_TONE[status.tone])}>{status.text}</span>
                  ) : null}
                </span>
                {changed > 0 ? (
                  <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-on-primary" aria-label={`${changed} unsaved changes`}>
                    {changed}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-4">
          <form onSubmit={submit} noValidate className="space-y-4">
            {formError ? (
              <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{formError}</p>
            ) : null}

            {group ? (
              <GroupPanel
                group={group}
                view={view}
                state={state}
                setState={setState}
                setValue={setValue}
                errors={errors}
                disabled={isSaving}
                hasChanges={hasChanges}
              />
            ) : null}

            {hasChanges ? (
              <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-surface p-3 shadow-lg">
                <span className="hidden h-8 w-8 items-center justify-center rounded-full bg-primary-soft text-primary sm:flex">
                  <Icon name="edit" className="h-4 w-4" />
                </span>
                <p className="min-w-0 flex-1 text-sm text-fg">
                  <strong>{changedCount} unsaved {changedCount === 1 ? 'change' : 'changes'}</strong>
                  <span className="hidden text-muted sm:inline"> in {changedGroups.map((entry) => GROUP_META[entry.id]?.title ?? entry.title).join(', ')}</span>
                </p>
                <Button disabled={isSaving} onClick={discard}>Discard</Button>
                <Button type="submit" variant="primary" loading={isSaving}>Save changes</Button>
              </div>
            ) : null}
          </form>

          {group?.id === 'email' ? <TestEmail hasUnsavedChanges={hasChanges} configured={view.smtpConfigured} /> : null}
        </div>
      </div>
    </div>
  );
}

function GroupPanel({ group, view, state, setState, setValue, errors, disabled, hasChanges }) {
  const meta = GROUP_META[group.id] ?? { icon: 'settings', title: group.title };
  const switches = group.settings.filter((setting) => setting.type === 'boolean');
  const fields = group.settings.filter((setting) => setting.type !== 'boolean');
  const switchList = (
    <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
      {switches.map((setting) => (
        <SwitchRow key={setting.key} setting={setting} checked={state.values[setting.key] === 'true'} error={errors[setting.key]} disabled={disabled} onChange={(checked) => setValue(setting.key, String(checked))} />
      ))}
    </div>
  );
  const field = (setting) => (
    <SettingField key={setting.key} setting={setting} state={state} setState={setState} error={errors[setting.key]} disabled={disabled} secretsKeyConfigured={view.secretsKeyConfigured} />
  );

  return (
    <section className="rounded-2xl border border-line bg-surface shadow-sm" aria-labelledby={`group-${group.id}`}>
      <header className="flex items-start gap-3 border-b border-line px-4 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <Icon name={meta.icon} className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0">
          <h2 id={`group-${group.id}`} className="text-base font-semibold text-fg">{meta.title}</h2>
          <p className="text-sm text-muted">{group.description}</p>
        </div>
      </header>

      <div className="space-y-4 p-4">
        {group.id === 'signin' ? <SignInSummary values={state.values} smtpConfigured={view.smtpConfigured} /> : null}
        {group.id === 'email' ? <EmailStatus configured={view.smtpConfigured} hasChanges={hasChanges} setValue={setValue} disabled={disabled} /> : null}

        {switches.length > 1 ? switchList : null}

        {group.id === 'shop' ? (
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_260px]">
            <div className="grid items-start gap-4 md:grid-cols-2">{fields.map(field)}</div>
            <ShopPreview values={state.values} />
          </div>
        ) : fields.length > 0 ? (
          <div className="grid items-start gap-4 md:grid-cols-2">{fields.map(field)}</div>
        ) : null}

        {/* A lone switch (like SSL for the email server) belongs with the fields it qualifies, so it comes after them. */}
        {switches.length === 1 ? switchList : null}
      </div>
    </section>
  );
}

function SwitchRow({ setting, checked, error, disabled, onChange }) {
  return (
    <div className="flex items-start justify-between gap-4 bg-surface px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-fg">{setting.label}</p>
        {setting.description ? <p className="mt-0.5 text-xs text-muted">{setting.description}</p> : null}
        {error ? <p role="alert" className="mt-1 text-xs font-medium text-danger">{error}</p> : null}
      </div>
      <Switch checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} label={<span className="sr-only">{setting.label}</span>} />
    </div>
  );
}

/** What a customer meets when they register or sign in, with the settings on screen now. */
function SignInSummary({ values, smtpConfigured }) {
  const email = values['auth.emailEnabled'] === 'true';
  const google = values['auth.googleEnabled'] === 'true';
  const verifyOnRegister = values['auth.registrationOtpEnabled'] !== 'false' || values['auth.requireEmailVerification'] !== 'false';
  const lines = [
    email
      ? { ok: smtpConfigured, text: smtpConfigured ? 'Customers can sign in with a one-time code sent by email.' : 'Email codes are on, but the email server is not set up, so codes cannot be sent yet.' }
      : { ok: null, text: 'Email code sign-in is off.' },
    google ? { ok: true, text: 'Customers can sign in with their Google account.' } : { ok: null, text: 'Google sign-in is off.' },
    {
      ok: null,
      text: verifyOnRegister
        ? 'New customers verify their email with a code before their account is ready.'
        : 'New customers can register without verifying; they still need an email code to sign in later.',
    },
  ];
  return (
    <div className="rounded-xl bg-bg px-4 py-3">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted">What customers get</p>
      <ul className="space-y-1">
        {lines.map((line) => (
          <li key={line.text} className="flex items-start gap-2 text-sm text-fg">
            <Icon
              name={line.ok === false ? 'alert' : line.ok ? 'check' : 'info'}
              className={cn('mt-0.5 h-4 w-4 shrink-0', line.ok === false ? 'text-warning' : line.ok ? 'text-success' : 'text-muted')}
            />
            {line.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmailStatus({ configured, hasChanges, setValue, disabled }) {
  return (
    <>
      <div role="status" className={cn('flex items-start gap-2 rounded-xl px-4 py-3 text-sm', configured ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning')}>
        <Icon name={configured ? 'check' : 'alert'} className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-semibold">{configured ? 'The saved email settings are complete' : 'Email is not set up yet'}</p>
          <p className="mt-0.5">
            {configured
              ? 'Send a test email below to check that messages really arrive.'
              : 'Fill in the server, username, password and sender, then save. Email codes need this to work.'}
            {hasChanges ? ' This reflects the saved settings; save your changes to update it.' : ''}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted">Fill in for:</span>
        {SMTP_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={disabled}
            onClick={() => {
              setValue('smtp.host', preset.host);
              setValue('smtp.port', preset.port);
              setValue('smtp.secure', preset.secure);
            }}
            className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-fg hover:border-primary hover:text-primary disabled:opacity-50">
            {preset.label}
          </button>
        ))}
        <span className="text-xs text-muted">Gmail needs an app password, not the normal account password.</span>
      </div>
    </>
  );
}

/** The contact block as customers see it in the app's Help & Support; empty boxes are hidden there too. */
function ShopPreview({ values }) {
  const rows = [
    { key: 'shop.phone', icon: 'phone', label: 'Call' },
    { key: 'shop.whatsapp', icon: 'whatsapp', label: 'WhatsApp' },
    { key: 'shop.email', icon: 'send', label: 'Email' },
    { key: 'shop.address', icon: 'location', label: 'Visit' },
    { key: 'shop.hours', icon: 'clock', label: 'Open' },
  ].filter((row) => filled(values[row.key]));
  const links = [
    { key: 'shop.privacyPolicyUrl', label: 'Privacy policy' },
    { key: 'shop.termsUrl', label: 'Terms of service' },
  ].filter((row) => filled(values[row.key]));
  return (
    <aside aria-label="Preview of the customer app" className="rounded-2xl border border-line bg-bg p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted">
        <Icon name="eye" className="h-3.5 w-3.5" /> In the app
      </p>
      <div className="rounded-xl bg-surface p-3 shadow-sm">
        <p className="mb-2 text-sm font-semibold text-fg">Help &amp; Support</p>
        {rows.length === 0 && links.length === 0 ? (
          <p className="text-xs text-muted">Nothing to show yet. Fill in a box to add it here.</p>
        ) : (
          <ul className="space-y-2">
            {rows.map((row) => (
              <li key={row.key} className="flex items-start gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                  <Icon name={row.icon} className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] text-muted">{row.label}</span>
                  <span className="block break-words text-xs font-medium text-fg">{values[row.key]}</span>
                </span>
              </li>
            ))}
            {links.map((row) => (
              <li key={row.key} className="flex items-center gap-2 text-xs font-medium text-primary">
                <Icon name="link" className="h-3.5 w-3.5" /> {row.label}
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

function SettingField({ setting, state, setState, error, disabled, secretsKeyConfigured }) {
  const { key } = setting;

  if (setting.secret) {
    const isRemoved = state.removed.has(key);
    const savedNote = isRemoved ? 'Will be removed when you save.' : setting.isSet ? 'A value is saved. Type a new one to replace it.' : 'Not set yet.';
    return (
      <div>
        <TextField
          label={
            <span className="inline-flex items-center gap-2">
              {setting.label}
              {setting.isSet && !isRemoved ? <Badge tone="success">Saved</Badge> : null}
            </span>
          }
          type="password"
          autoComplete="new-password"
          hint={`${setting.description ?? ''} ${savedNote}`.trim()}
          placeholder={setting.isSet && !isRemoved ? '•••••••• (saved, hidden)' : ''}
          value={state.secrets[key] ?? ''}
          error={error}
          disabled={disabled || !secretsKeyConfigured}
          onChange={(event) =>
            setState((current) => {
              const removed = new Set(current.removed);
              removed.delete(key);
              return { ...current, secrets: { ...current.secrets, [key]: event.target.value }, removed };
            })
          }
        />
        {setting.isSet ? (
          <button
            type="button"
            disabled={disabled}
            className="mt-1 text-xs font-medium text-danger hover:underline disabled:opacity-50"
            onClick={() =>
              setState((current) => {
                const removed = new Set(current.removed);
                if (removed.has(key)) removed.delete(key);
                else removed.add(key);
                return { ...current, secrets: { ...current.secrets, [key]: '' }, removed };
              })
            }>
            {isRemoved ? 'Keep the saved value' : 'Remove the saved value'}
          </button>
        ) : null}
      </div>
    );
  }

  if (setting.type === 'choice') {
    return (
      <SelectField label={setting.label} hint={setting.description ?? undefined} value={state.values[key] ?? ''} error={error} disabled={disabled}
        onChange={(event) => setState((current) => ({ ...current, values: { ...current.values, [key]: event.target.value } }))}>
        {(setting.options ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </SelectField>
    );
  }

  const range = setting.type === 'number' && setting.min !== null && setting.max !== null ? `Between ${setting.min} and ${setting.max}.` : '';
  return (
    <TextField
      label={setting.label}
      type={setting.type === 'email' ? 'email' : 'text'}
      inputMode={setting.type === 'number' ? 'numeric' : undefined}
      hint={[setting.description, range].filter(Boolean).join(' ') || undefined}
      placeholder={setting.placeholder ?? undefined}
      value={state.values[key] ?? ''}
      error={error}
      disabled={disabled}
      autoComplete="off"
      onChange={(event) => setState((current) => ({ ...current, values: { ...current.values, [key]: event.target.value } }))}
    />
  );
}

function TestEmail({ hasUnsavedChanges, configured }) {
  const admin = useAdmin();
  const toast = useToast();
  const [to, setTo] = useState(admin.email);
  const [isSending, setIsSending] = useState(false);
  const [result, setResult] = useState(null);

  const send = async () => {
    setIsSending(true);
    setResult(null);
    try {
      const sent = await sendTestEmail(to.trim() || undefined);
      setResult({ ok: true, message: `Sent to ${sent.sentTo}. Check that inbox (and spam).` });
      toast.success('Test email sent.');
    } catch (error) {
      setResult({ ok: false, message: error instanceof ApiError ? describeApiError(error) : 'The test failed.' });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-surface p-4 shadow-sm" aria-labelledby="test-email-title">
      <h2 id="test-email-title" className="flex items-center gap-2 text-sm font-semibold text-fg">
        <Icon name="send" className="h-4 w-4 text-primary" /> Send a test email
      </h2>
      <p className="mb-3 mt-0.5 text-sm text-muted">
        Uses the <strong>saved</strong> settings{hasUnsavedChanges ? ' (save your changes first)' : ''}. A wrong password shows up here
        instead of at a customer&apos;s sign-in.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <TextField label="Send to" type="email" fieldClassName="w-72 max-w-full" value={to} onChange={(event) => setTo(event.target.value)} disabled={isSending} />
        <Button onClick={send} loading={isSending} disabled={to.trim() === '' || !configured}>
          Send test email
        </Button>
      </div>
      {!configured ? <p className="mt-2 text-xs text-muted">Available once the email settings are saved and complete.</p> : null}
      {result ? (
        <p role={result.ok ? 'status' : 'alert'} className={cn('mt-3 text-sm', result.ok ? 'text-success' : 'text-danger')}>{result.message}</p>
      ) : null}
    </section>
  );
}
