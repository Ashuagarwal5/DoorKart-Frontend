'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SelectField, TextArea, TextField } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { Switch } from '@/components/ui/switch';
import { QueryView, FormSkeleton } from '@/components/ui/states';
import { useToast } from '@/components/ui/toast';
import { useApiQuery } from '@/hooks/use-api-query';
import { ApiError, describeApiError, toApiError } from '@/services/api/api-error';
import {
  createTemplate,
  fetchNotificationEvents,
  fetchNotificationVariables,
  fetchTargetOptions,
  previewTemplate,
  updateTemplate,
} from '@/services/api/notifications-api';

import { EventPicker } from './event-picker';
import { PhonePreview } from './phone-preview';
import { TEMPLATE_SUGGESTIONS } from './template-suggestions';

/** Loads the registries the form needs, then renders it. */
/** `initialEventKey` pre-picks the event for a new template, e.g. when opened from the events list. */
export function TemplateFormLoader({ template, initialEventKey }) {
  const query = useApiQuery('notification-template-meta', async () => {
    const [events, variables, targets] = await Promise.all([
      fetchNotificationEvents(),
      fetchNotificationVariables(),
      fetchTargetOptions(),
    ]);
    return { events, variables, targets };
  });
  return <QueryView query={query} skeleton={<FormSkeleton />}>{(meta) => <TemplateForm meta={meta} template={template} initialEventKey={initialEventKey} />}</QueryView>;
}

const KEY_PATTERN = /^[a-z][a-z0-9_]{2,59}$/;
// The server's own limits for what may be typed. Longer than what a customer sees, because variables are replaced.
const TEXT_MAX = { title: 200, body: 600 };

function metadataToText(metadata) {
  return metadata ? Object.entries(metadata).map(([key, value]) => `${key}=${value}`).join('\n') : '';
}

function parseMetadata(text) {
  const entries = {};
  for (const line of text.split('\n').map((value) => value.trim()).filter(Boolean)) {
    const index = line.indexOf('=');
    if (index < 1) return 'invalid';
    entries[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }
  return Object.keys(entries).length === 0 ? null : entries;
}

function TemplateForm({ meta, template, initialEventKey }) {
  const router = useRouter();
  const toast = useToast();
  const isEdit = template !== undefined;
  const startEvent = isEdit ? undefined : meta.events.find((candidate) => candidate.key === initialEventKey) ?? meta.events[0];
  // A new template for an event with nothing enabled starts switched on, so it sends once saved.
  const startEnabled = startEvent ? !startEvent.templates.some((candidate) => candidate.isEnabled) : false;

  const [form, setForm] = useState({
    key: template?.key ?? (startEvent ? slugify(startEvent.name) : ''),
    name: template?.name ?? startEvent?.name ?? '',
    eventKey: template?.eventKey ?? startEvent?.key ?? '',
    title: template?.title ?? '',
    body: template?.body ?? '',
    imageUrl: template?.imageUrl ?? '',
    targetScreen: template?.targetScreen ?? '',
    metadata: metadataToText(template?.metadata ?? null),
    isEnabled: template?.isEnabled ?? startEnabled,
  });
  const [nameEdited, setNameEdited] = useState(false);
  const eventLabelId = useId();
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [focused, setFocused] = useState('body');
  const [keyEdited, setKeyEdited] = useState(false);
  const formRef = useRef(null);

  const event = meta.events.find((candidate) => candidate.key === form.eventKey);
  const allowed = new Set(event?.variables ?? []);
  const variables = meta.variables.filter((variable) => allowed.has(variable.key));
  const groups = [...new Set(variables.map((variable) => variable.group))];
  const suggestion = TEMPLATE_SUGGESTIONS[form.eventKey];
  const changeText = (field, value) => {
    setForm((old) => ({ ...old, [field]: value }));
    setErrors((old) => (old[field] ? { ...old, [field]: undefined } : old));
  };
  const useSuggestion = () => {
    setForm((old) => ({ ...old, title: suggestion.title, body: suggestion.body }));
    setErrors((old) => ({ ...old, title: undefined, body: undefined }));
  };

  /** A new template follows the event: its name (until typed over) and whether it starts on. */
  const changeEvent = (eventKey) => {
    const next = meta.events.find((candidate) => candidate.key === eventKey);
    setForm((old) => {
      const name = isEdit || nameEdited || !next ? old.name : next.name;
      return {
        ...old,
        eventKey,
        name,
        key: isEdit || keyEdited ? old.key : slugify(name),
        isEnabled: isEdit || !next ? old.isEnabled : !next.templates.some((candidate) => candidate.isEnabled),
      };
    });
  };

  // Live preview: rendered by the server with sample data, exactly as customers will see it.
  useEffect(() => {
    if (!form.eventKey) return undefined;
    let stale = false;
    const timer = setTimeout(() => {
      previewTemplate({
        eventKey: form.eventKey,
        title: form.title,
        body: form.body,
        targetScreen: form.targetScreen || null,
      }).then(
        (result) => { if (!stale) setPreview(result); },
        () => { if (!stale) setPreview(null); }
      );
    }, 350);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [form.eventKey, form.title, form.body, form.targetScreen]);

  function insertVariable(key) {
    const token = `{${key}}`;
    const element = formRef.current?.elements.namedItem(focused);
    const current = form[focused];
    const start = element?.selectionStart ?? current.length;
    const end = element?.selectionEnd ?? current.length;
    const next = current.slice(0, start) + token + current.slice(end);
    // maxLength stops typing only, and the server refuses a longer text, which would leave the preview empty.
    if (next.length > TEXT_MAX[focused]) {
      setErrors((old) => ({ ...old, [focused]: `No room for ${token}. The ${focused === 'title' ? 'title' : 'message'} can have up to ${TEXT_MAX[focused]} characters. Shorten it first.` }));
      return;
    }
    setErrors((old) => ({ ...old, [focused]: undefined }));
    setForm((old) => ({ ...old, [focused]: next }));
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  async function submit(submitEvent) {
    submitEvent.preventDefault();
    setFormError('');
    const nextErrors = {};
    if (!isEdit && !KEY_PATTERN.test(form.key)) nextErrors['key'] = 'Use 3–60 lowercase letters, digits or underscores, starting with a letter.';
    if (form.name.trim().length < 3) nextErrors['name'] = 'Enter at least 3 characters.';
    if (!form.title.trim()) nextErrors['title'] = 'Enter a title.';
    if (!form.body.trim()) nextErrors['body'] = 'Enter a message.';
    if (form.imageUrl.trim() && !/^https:\/\/\S+$/i.test(form.imageUrl.trim())) nextErrors['imageUrl'] = 'Use a full https:// address.';
    const metadata = parseMetadata(form.metadata);
    if (metadata === 'invalid') nextErrors['metadata'] = 'Use one key=value per line.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || metadata === 'invalid') return;

    const payload = {
      key: form.key,
      name: form.name.trim(),
      eventKey: form.eventKey,
      title: form.title.trim(),
      body: form.body.trim(),
      imageUrl: form.imageUrl.trim() || null,
      targetScreen: form.targetScreen || null,
      metadata,
      isEnabled: form.isEnabled,
    };

    setBusy(true);
    try {
      if (isEdit) {
        const { eventKey, name, title, body, imageUrl, targetScreen, metadata: meta2, isEnabled } = payload;
        await updateTemplate(template.id, { eventKey, name, title, body, imageUrl, targetScreen, metadata: meta2, isEnabled });
      } else {
        await createTemplate(payload);
      }
      toast.success(isEdit ? 'Template saved.' : 'Template created.');
      router.push('/notifications/templates');
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError instanceof ApiError && Object.keys(apiError.fieldErrors).length > 0) setErrors(apiError.fieldErrors);
      setFormError(describeApiError(apiError));
    } finally {
      setBusy(false);
    }
  }

  const titleLength = Array.from(form.title).length;
  const bodyLength = Array.from(form.body).length;
  const titleLimit = preview?.limits.title ?? 65;
  const bodyLimit = preview?.limits.body ?? 240;
  const activeOther = event?.templates.find((candidate) => candidate.isEnabled && candidate.id !== template?.id);
  const counter = (length, limit) => (
    <span className={length > limit ? 'text-danger' : 'text-muted'}>{length} / {limit} visible characters</span>
  );

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-5 pb-4">
        <Card title="1 · What triggers it">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Internal name"
              required
              value={form.name}
              maxLength={100}
              error={errors['name']}
              placeholder="Order delivered"
              hint="Only staff see this."
              onChange={(e) => {
                const name = e.target.value;
                setNameEdited(true);
                setForm((old) => ({
                  ...old,
                  name,
                  key: isEdit || keyEdited ? old.key : slugify(name),
                }));
              }}
            />
            <TextField
              label="Unique identifier"
              required
              disabled={isEdit}
              value={form.key}
              maxLength={60}
              placeholder="order_delivered"
              hint={isEdit ? 'Cannot be changed after creation.' : 'Filled in from the name; lowercase letters, digits, underscores.'}
              error={errors['key']}
              onChange={(e) => {
                setKeyEdited(true);
                setForm({ ...form, key: e.target.value });
              }}
            />
          </div>
          <div className="mt-4">
            <EventPicker events={meta.events} value={form.eventKey} onChange={changeEvent} currentTemplateId={template?.id} labelId={eventLabelId} />
          </div>
        </Card>

        <Card title="2 · What the customer reads">
          <div className="space-y-4">
            {suggestion ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-tint px-3 py-2">
                <p className="flex items-center gap-2 text-sm text-fg">
                  <Icon name="bulb" className="h-4 w-4 text-primary" />
                  {form.title || form.body ? 'Suggested wording is available for this event.' : 'Start from suggested wording for this event, then edit it.'}
                </p>
                <Button size="sm" variant={form.title || form.body ? 'secondary' : 'primary'} onClick={useSuggestion}>
                  {form.title || form.body ? 'Replace with suggestion' : 'Use suggested wording'}
                </Button>
              </div>
            ) : null}
            <div className="space-y-1">
              <TextField
                name="title"
                label="Title"
                required
                value={form.title}
                maxLength={TEXT_MAX.title}
                placeholder={suggestion?.title ?? 'Order delivered!'}
                error={errors['title']}
                onFocus={() => setFocused('title')}
                onChange={(e) => changeText('title', e.target.value)}
              />
              <p className="text-xs">{counter(titleLength, titleLimit)}</p>
            </div>
            <div className="space-y-1">
              <TextArea
                name="body"
                label="Message"
                required
                rows={4}
                value={form.body}
                maxLength={TEXT_MAX.body}
                placeholder={suggestion?.body ?? 'Hi {username}, your order {order_number} has been delivered.'}
                error={errors['body']}
                onFocus={() => setFocused('body')}
                onChange={(e) => changeText('body', e.target.value)}
              />
              <p className="text-xs">{counter(bodyLength, bodyLimit)}</p>
              {/\n/.test(form.body) ? (
                <p className="flex items-start gap-1.5 text-xs text-muted">
                  <Icon name="info" className="mt-0.5 h-3.5 w-3.5" />
                  <span>Line breaks are kept, up to one blank line in a row. A collapsed push shows the first line; the customer sees the rest when they expand it or open the inbox.</span>
                </p>
              ) : null}
            </div>
            <div className="rounded-lg border border-line bg-bg p-3">
              <p className="mb-2 text-xs font-medium text-muted">
                Insert a variable into the {focused === 'title' ? 'title' : 'message'} (click)
              </p>
              <VariablePicker variables={variables} groups={groups} onPick={insertVariable} />
            </div>
          </div>
        </Card>

        <Card title="3 · Where it leads">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Opens screen"
              value={form.targetScreen}
              onChange={(e) => setForm({ ...form, targetScreen: e.target.value })}
              hint="Only app screens from this list can be opened.">
              <option value="">
                Event default{event ? ` (${meta.targets.find((t) => t.key === event.defaultTarget)?.label ?? event.defaultTarget})` : ''}
              </option>
              {meta.targets.map((target) => <option key={target.key} value={target.key}>{target.label}</option>)}
            </SelectField>
            <TextField
              label="Image URL (optional)"
              value={form.imageUrl}
              error={errors['imageUrl']}
              placeholder="https://…"
              hint="Shown in the expanded push; must be https."
              onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            />
          </div>
          <details className="mt-4 rounded-lg border border-line px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">Advanced: metadata</summary>
            <div className="mt-3">
              <TextArea
                label="Metadata (optional)"
                rows={2}
                value={form.metadata}
                error={errors['metadata']}
                hint="One key=value per line, up to 10. For your own reference; not shown to customers."
                onChange={(e) => setForm({ ...form, metadata: e.target.value })}
              />
            </div>
          </details>
        </Card>

        <Card title="4 · Turn it on">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-fg">Send this notification when the event happens</p>
              <p className={activeOther && form.isEnabled ? 'text-xs text-warning' : 'text-xs text-muted'}>
                {activeOther
                  ? `“${activeOther.name}” is enabled for this event now. Turning this on switches that one off.`
                  : 'Only one template per event can be on. Leave it off to save a draft.'}
              </p>
            </div>
            <Switch label={form.isEnabled ? 'On' : 'Off (draft)'} checked={form.isEnabled} onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })} />
          </div>
        </Card>

        {formError ? <p role="alert" className="rounded-lg border border-danger p-3 text-sm text-danger">{formError}</p> : null}

        <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-end gap-2 border-t border-line bg-bg/95 px-1 py-3 backdrop-blur">
          <Button type="button" disabled={busy} onClick={() => router.push('/notifications/templates')}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>{isEdit ? 'Save changes' : 'Create template'}</Button>
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20">
        <Card title="Live preview">
          <div className="space-y-4">
            {preview && preview.problems.length > 0 ? (
              <ul role="alert" className="list-disc space-y-1 rounded-lg bg-danger-soft p-3 pl-7 text-sm text-danger">
                {preview.problems.map((problem, index) => <li key={index}>{problem.message}</li>)}
              </ul>
            ) : null}
            <PhonePreview
              rendered={preview?.rendered}
              imageUrl={form.imageUrl.trim()}
              opensLabel={meta.targets.find((target) => target.key === (form.targetScreen || event?.defaultTarget))?.label}
            />
            <p className="text-xs text-muted">Filled with a sample customer and order, exactly as the server would send it.</p>
          </div>
        </Card>
      </aside>
    </form>
  );
}

function slugify(value) {
  const slug = value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
  return /^[a-z]/.test(slug) ? slug : slug ? `t_${slug}`.slice(0, 60) : '';
}

function VariablePicker({
  variables, groups, onPick,
}) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  return (
    <div className="space-y-3">
      <input
        type="search"
        aria-label="Filter variables"
        placeholder="Filter variables…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="min-h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm"
      />
      {groups.map((group) => {
        const items = variables.filter(
          (variable) => variable.group === group && (!needle || variable.key.includes(needle) || variable.label.toLowerCase().includes(needle))
        );
        if (items.length === 0) return null;
        return (
          <div key={group}>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{group}</p>
            <div className="flex flex-wrap gap-1.5">
              {items.map((variable) => (
                <button
                  key={variable.key}
                  type="button"
                  title={`{${variable.key}} — ${variable.description} Example: ${variable.sample}`}
                  className="group inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-left text-xs hover:border-primary hover:bg-primary-soft/40"
                  onClick={() => onPick(variable.key)}>
                  <Icon name="plus" className="h-3 w-3 text-muted group-hover:text-primary" />
                  <span className="font-medium text-fg group-hover:text-primary">{variable.label}</span>
                  <code className="font-mono text-[10px] text-muted">{`{${variable.key}}`}</code>
                  {variable.sensitive ? <span title="Inbox only: the push shows a generic word"><Icon name="eyeOff" className="h-3 w-3 text-warning" /></span> : null}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <Icon name="eyeOff" className="h-3 w-3 text-warning" /> Inbox only: the push shows a generic word instead. Hover a chip for an example. Every variable is listed in the Variables tab.
      </p>
    </div>
  );
}
