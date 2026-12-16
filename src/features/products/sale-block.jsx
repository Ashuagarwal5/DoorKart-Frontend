'use client';

import { useState } from 'react';

import { DateTimePicker } from '@/components/ui/date-time-picker';
import { Icon } from '@/components/ui/icons';
import { useNow } from '@/hooks/use-now';
import { cn } from '@/utils/cn';
import { formatCurrency, paiseToRupeeInput } from '@/utils/money';
import { describeLength, formatRemaining, parseLocalInput, saleState, toLocalInput } from '@/utils/sale';
import { MoneyField, PercentInput, Switch } from './product-form-parts';
import { validateSale } from './product-form-model';

const LENGTHS = [
  { label: '8 hours', hours: 8 },
  { label: '24 hours', hours: 24 },
  { label: '3 days', hours: 72 },
  { label: '7 days', hours: 168 },
  { label: '30 days', hours: 720 },
];
const PERCENTS = [10, 20, 30, 40, 50];

const dayFormatter = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function Chip({ selected, disabled, onClick, children }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        selected ? 'border-danger bg-danger text-white' : 'border-line bg-surface text-fg hover:border-danger hover:text-danger'
      )}>
      {children}
    </button>
  );
}

function Step({ number, title, hint, children }) {
  return (
    <section>
      <div className="mb-3 flex items-center gap-2.5">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-danger text-xs font-bold text-white">{number}</span>
        <div>
          <h4 className="text-sm font-semibold leading-tight text-fg">{title}</h4>
          {hint ? <p className="text-xs text-muted">{hint}</p> : null}
        </div>
      </div>
      <div className="space-y-3 sm:pl-[34px]">{children}</div>
    </section>
  );
}

const STATUS = {
  active: { text: 'Running now', tone: 'bg-danger text-white' },
  scheduled: { text: 'Scheduled', tone: 'bg-warning-soft text-warning' },
  ended: { text: 'Already ended', tone: 'bg-bg text-muted' },
};

/** What customers will see: the deal as a card, the countdown, and where "now" sits on the timeline. */
function DealCard({ sale, pricing, state, now }) {
  if (!sale) {
    return (
      <div className="flex h-full min-h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface p-5 text-center">
        <Icon name="bell" className="h-6 w-6 text-muted" />
        <p className="mt-2 text-sm font-medium text-fg">Your deal shows up here</p>
        <p className="mt-0.5 text-xs text-muted">Enter a sale price and choose when it starts and ends.</p>
      </div>
    );
  }
  const total = sale.endsAt - sale.startsAt;
  const progress = state === 'active' ? Math.min(1, Math.max(0, (now - sale.startsAt) / total)) : state === 'ended' ? 1 : 0;
  return (
    <div className="overflow-hidden rounded-2xl bg-surface shadow-sm ring-1 ring-line">
      <div className={cn('flex items-center justify-between px-4 py-2 text-xs font-semibold', STATUS[state].tone)}>
        <span>{STATUS[state].text}</span>
        <span className="tabular-nums">
          {state === 'active' ? `Ends in ${formatRemaining(sale.endsAt - now)}` : state === 'scheduled' ? `Starts in ${formatRemaining(sale.startsAt - now)}` : ''}
        </span>
      </div>
      <div className="p-4">
        <p className="text-xs text-muted">Customers will see</p>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
          <span className="text-2xl font-bold tabular-nums text-danger">{formatCurrency(sale.pricePaise)}</span>
          <span className="text-sm tabular-nums text-muted line-through">{formatCurrency(pricing.mrp)}</span>
          <span className="rounded bg-success-soft px-1.5 py-0.5 text-[11px] font-bold text-success">{sale.discountPercent}% OFF</span>
        </p>
        <p className="mt-1 text-xs text-muted">Customers save {formatCurrency(pricing.mrp - sale.pricePaise)} on the MRP.</p>

        <div className="mt-4" aria-hidden="true">
          <div className="h-1.5 overflow-hidden rounded-full bg-bg">
            <div className="h-full rounded-full bg-danger transition-[width] duration-1000" style={{ width: `${progress * 100}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between gap-2 text-[11px] text-muted">
            <span>{dayFormatter.format(sale.startsAt)}</span>
            <span className="text-right">{dayFormatter.format(sale.endsAt)}</span>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">
          Runs for {describeLength(total)}. Afterwards the price goes back to {formatCurrency(pricing.selling)}.
        </p>
      </div>
    </div>
  );
}

/** "Run a sale": a lower price between two moments, like the deals on big shopping apps. */
export function SaleBlock({ values, set, errors, pricing, disabled, saved = null }) {
  const sale = pricing.sale;
  const savedLive = saved?.saleStatus === 'ACTIVE' || saved?.saleStatus === 'SCHEDULED';
  const savedEnded = saved?.saleStatus === 'ENDED';
  const now = useNow(Boolean((values.saleOn && sale) || savedLive));
  const state = sale ? saleState(sale.startsAt, sale.endsAt, new Date(now)) : null;

  const turnOn = (on) => {
    set('saleOn', on);
    if (!on) return;
    // A sensible starting point: from now, for a day.
    const start = values.saleStart || toLocalInput(new Date());
    if (!values.saleStart) set('saleStart', start);
    if (!values.saleEnd) set('saleEnd', toLocalInput(new Date((parseLocalInput(start) ?? new Date()).getTime() + 24 * 3600000)));
  };
  // The box shows the sale's real length (when no quick button says it) except while being typed in.
  const [hoursText, setHoursText] = useState('');
  const [typingHours, setTypingHours] = useState(false);
  const changeHours = (event) => {
    const next = event.target.value.replace(/\D/g, '').slice(0, 4);
    setHoursText(next);
    const hours = Number(next);
    if (hours >= 1 && hours <= 8784) lengthOf(hours);
  };
  const extendBy = (days) => {
    const end = parseLocalInput(values.saleEnd) ?? new Date();
    set('saleEnd', toLocalInput(new Date(end.getTime() + days * 86400000)));
  };
  // Start a finished sale over: same price and length, beginning now.
  const runAgain = () => {
    const from = new Date();
    const span = new Date(saved.saleEndsAt) - new Date(saved.saleStartsAt);
    set('saleOn', true);
    set('saleStart', toLocalInput(from));
    set('saleEnd', toLocalInput(new Date(from.getTime() + Math.min(Math.max(span, 5 * 60000), 366 * 86400000))));
    if (saved.salePricePaise !== null && pricing.selling !== null && saved.salePricePaise < pricing.selling) set('salePrice', paiseToRupeeInput(saved.salePricePaise));
  };
  const startNow = () => set('saleStart', toLocalInput(new Date()));
  const lengthOf = (hours) => {
    const from = parseLocalInput(values.saleStart) ?? new Date();
    if (!values.saleStart) set('saleStart', toLocalInput(from));
    set('saleEnd', toLocalInput(new Date(from.getTime() + hours * 3600000)));
  };

  // Live messages as the fields are filled in; saving shows the same ones again.
  const live = validateSale(values, pricing);
  const startError = errors.saleStartsAt ?? (values.saleStart ? live.saleStartsAt : undefined);
  const endError = errors.saleEndsAt ?? (values.saleEnd ? live.saleEndsAt : undefined);
  const priceError = errors.salePricePaise ?? (values.salePrice.trim() ? live.salePricePaise : undefined);
  const today = new Date();
  const startLimit = toLocalInput(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const start = parseLocalInput(values.saleStart);
  const endMin = start ? toLocalInput(new Date(start.getTime() + 5 * 60000)) : toLocalInput(today);
  const endMax = start ? toLocalInput(new Date(start.getTime() + 366 * 86400000)) : undefined;
  const loses = pricing.cost !== null && sale && sale.pricePaise < pricing.cost;
  const canDiscount = pricing.mrp !== null && pricing.mrp > 0 && pricing.priceValid;
  const endDate = parseLocalInput(values.saleEnd);
  const length = start && endDate ? endDate - start : null;
  const salePaise = sale?.pricePaise ?? null;
  const isPresetLength = length !== null && LENGTHS.some((item) => Math.abs(length - item.hours * 3600000) < 60000);
  const lengthHours = length !== null && length > 0 && !isPresetLength ? String(Math.round((length / 3600000) * 100) / 100) : '';
  const salePercent = canDiscount && salePaise !== null && salePaise < pricing.mrp ? Math.round(((pricing.mrp - salePaise) / pricing.mrp) * 10000) / 100 : null;
  const hasProblem = Boolean(startError || endError || priceError);

  return (
    <div id="sale-section" className={cn('mt-5 scroll-mt-36 rounded-2xl border', values.saleOn ? 'border-danger/30 bg-danger-soft/10' : 'border-dashed border-line')}>
      <div className="flex flex-wrap items-center gap-3 p-4">
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', values.saleOn ? 'bg-danger text-white' : 'bg-danger-soft text-danger')}>
          <Icon name="bell" className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
            Run a timed sale
            <span className="text-xs font-normal text-muted">optional</span>
            {values.saleOn && state ? <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', STATUS[state].tone)}>{STATUS[state].text}</span> : null}
          </p>
          <p className="mt-0.5 text-xs text-muted">A lower price for a few hours or days. The app shows the old price crossed out and a live countdown.</p>
        </div>
        <Switch checked={Boolean(values.saleOn)} onChange={(event) => turnOn(event.target.checked)} disabled={disabled} label={values.saleOn ? 'On' : 'Off'} />
      </div>

      {savedLive && values.saleOn ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-danger/20 bg-surface px-4 py-3 text-xs">
          <p className="min-w-0 flex-1 basis-64 text-muted">
            <span className="font-semibold text-fg">Saved on this product:</span> {formatCurrency(saved.salePricePaise)}, {saved.saleStatus === 'ACTIVE' ? 'ends' : 'starts'} {dayFormatter.format(new Date(saved.saleStatus === 'ACTIVE' ? saved.saleEndsAt : saved.saleStartsAt))}
            {saved.saleStatus === 'ACTIVE' ? <span className="ml-2 rounded bg-danger px-1.5 py-0.5 font-semibold tabular-nums text-white">{formatRemaining(new Date(saved.saleEndsAt) - now)} left</span> : null}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted">Extend:</span>
            <Chip disabled={disabled} onClick={() => extendBy(1)}>+1 day</Chip>
            <Chip disabled={disabled} onClick={() => extendBy(7)}>+7 days</Chip>
            <button type="button" disabled={disabled} onClick={() => set('saleOn', false)} className="rounded-full border border-danger/40 px-3 py-1 text-xs font-semibold text-danger hover:bg-danger-soft disabled:opacity-40">End sale now</button>
          </div>
        </div>
      ) : null}

      {savedLive && !values.saleOn ? (
        <div role="status" className="flex flex-wrap items-center gap-3 border-t border-warning/30 bg-warning-soft px-4 py-3 text-xs text-warning">
          <Icon name="alert" className="h-4 w-4 shrink-0" />
          <p className="min-w-0 flex-1 basis-64">This sale ({formatCurrency(saved.salePricePaise)}) ends as soon as you save. Customers go back to {formatCurrency(pricing.selling ?? saved.salePricePaise)}.</p>
          <button type="button" onClick={() => set('saleOn', true)} className="rounded-full border border-warning/50 bg-surface px-3 py-1 font-semibold hover:bg-bg">Keep the sale</button>
        </div>
      ) : null}

      {savedEnded && !values.saleOn ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 text-xs text-muted">
          <p className="min-w-0 flex-1 basis-64">The last sale ended on {dayFormatter.format(new Date(saved.saleEndsAt))} at {formatCurrency(saved.salePricePaise)}.</p>
          <button type="button" disabled={disabled} onClick={runAgain} className="rounded-full border border-line bg-surface px-3 py-1 font-semibold text-fg hover:border-danger hover:text-danger disabled:opacity-40">Run it again</button>
        </div>
      ) : null}

      {values.saleOn ? (
        <div className="grid gap-6 border-t border-danger/20 p-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="space-y-6">
            <Step number="1" title="Sale price" hint="What customers pay while the sale runs.">
              <div className="max-w-xs">
                <MoneyField label="Sale price" required placeholder="0" hint={pricing.selling !== null ? `Normally ${formatCurrency(pricing.selling)}.` : 'Set the selling price first.'} value={values.salePrice} onChange={(event) => set('salePrice', event.target.value)} error={priceError} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted">Quick pick:</span>
                {PERCENTS.map((percent) => {
                  const target = canDiscount ? Math.round((pricing.mrp * (100 - percent)) / 100) : null;
                  return (
                    <Chip key={percent} selected={target !== null && salePaise === target} disabled={disabled || target === null || target >= pricing.selling} onClick={() => set('salePrice', paiseToRupeeInput(target))}>
                      {percent}% off MRP
                    </Chip>
                  );
                })}
                <PercentInput current={salePercent !== null && !PERCENTS.includes(salePercent) ? salePercent : null} disabled={disabled || !canDiscount} label="Custom percent off MRP" onApply={(percent) => { const target = Math.round((pricing.mrp * (100 - percent)) / 100); if (target < pricing.selling) set('salePrice', paiseToRupeeInput(target)); }} />
              </div>
            </Step>

            <Step number="2" title="When" hint="Pick the dates, or choose how long it runs.">
              <div className="grid gap-4 sm:grid-cols-2">
                <DateTimePicker label="Starts" required value={values.saleStart} onChange={(value) => set('saleStart', value)} min={startLimit} error={startError} disabled={disabled} hint={<button type="button" onClick={startNow} className="font-semibold text-danger hover:underline">Start right now</button>} />
                <DateTimePicker label="Ends" required value={values.saleEnd} onChange={(value) => set('saleEnd', value)} min={endMin} max={endMax} error={endError} disabled={disabled} placeholder="Choose when it ends" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted">Or run for, counted from the start:</span>
                {LENGTHS.map((item) => (
                  <Chip key={item.label} selected={length !== null && Math.abs(length - item.hours * 3600000) < 60000} disabled={disabled} onClick={() => lengthOf(item.hours)}>
                    {item.label}
                  </Chip>
                ))}
                <label className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <span aria-hidden="true">Custom</span>
                  <span className="relative">
                    <input type="text" inputMode="numeric" disabled={disabled} value={typingHours ? hoursText : lengthHours} onFocus={() => { setHoursText(lengthHours); setTypingHours(true); }} onBlur={() => setTypingHours(false)} onChange={changeHours} placeholder="0" aria-label="Custom length in hours" className="h-7 w-20 rounded-full border border-line bg-surface pl-3 pr-12 text-xs font-medium text-fg tabular-nums disabled:opacity-40" />
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted">hours</span>
                  </span>
                </label>
              </div>
              <p className="text-xs text-muted">Up to 8,784 hours (366 days).</p>
            </Step>

            {loses ? (
              <p role="alert" className="flex gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
                <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
                <span>The sale price is below your cost of {formatCurrency(pricing.cost)}. You would lose {formatCurrency(pricing.cost - sale.pricePaise)} on every unit sold.</span>
              </p>
            ) : null}
          </div>

          <aside className="space-y-3 lg:sticky lg:top-36 lg:self-start" aria-label="Sale preview">
            <DealCard sale={hasProblem ? null : sale} pricing={pricing} state={state} now={now} />
            <ul className="space-y-1 text-xs text-muted">
              <li>• Quantity packs keep their own prices; the sale is for single units.</li>
              <li>• The price returns by itself when the sale ends.</li>
              <li>• Times use this computer&apos;s clock and time zone.</li>
            </ul>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
