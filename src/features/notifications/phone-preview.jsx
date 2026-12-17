"use client";

import { useState } from "react";

import { Icon } from "@/components/ui/icons";
import { cn } from "@/utils/cn";

const VIEWS = [
  { key: "lock", label: "Lock screen", icon: "lock" },
  { key: "inbox", label: "App inbox", icon: "bell" },
];

function Placeholder({ children }) {
  return <span className="font-normal text-slate-400">{children}</span>;
}

/** The phone's top row: time on the left, signal, wifi and battery on the right. */
function StatusBar() {
  return (
    <div aria-hidden="true" className="relative z-10 flex items-center justify-between px-6 pt-3 text-[11px] font-semibold text-slate-800">
      <span>9:41</span>
      <span className="flex items-center gap-1">
        <Icon name="signal" className="h-3 w-3" />
        <Icon name="wifi" className="h-3 w-3" />
        <Icon name="battery" className="h-3.5 w-3.5" />
      </span>
    </div>
  );
}

function AppIcon({ className }) {
  return (
    <span aria-hidden="true" className={cn("flex shrink-0 items-center justify-center rounded-md bg-primary font-bold text-white", className)}>
      D
    </span>
  );
}

function HomeIndicator() {
  return <span aria-hidden="true" className="mx-auto mb-2 block h-1 w-24 rounded-full bg-slate-900/70" />;
}

/** A notification card as it sits on a light lock screen. */
function LockScreen({ title, body, storeName, hasImage }) {
  return (
    <div className="flex min-h-[30rem] flex-col bg-gradient-to-b from-sky-100 via-indigo-50 to-rose-50">
      <StatusBar />
      <div className="mt-5 text-center text-slate-800">
        <Icon name="lock" className="mx-auto h-4 w-4 text-slate-500" />
        <p className="mt-1 text-[11px] font-medium text-slate-600">Wednesday, 16 December</p>
        <p className="text-6xl font-extralight leading-none tracking-tight">9:41</p>
      </div>

      <div className="mx-2.5 mt-6 rounded-2xl bg-white/80 p-3 shadow-[0_8px_24px_rgba(15,23,42,0.10)] ring-1 ring-white backdrop-blur">
        <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
          <AppIcon className="h-4 w-4 rounded text-[9px]" />
          <span className="font-semibold text-slate-700">{storeName}</span>
          <span className="ml-auto">now</span>
        </p>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <p className="break-words text-[13px] font-semibold leading-snug text-slate-900">
              {title || <Placeholder>Your title appears here</Placeholder>}
            </p>
            <p className="mt-0.5 whitespace-pre-line break-words text-[13px] leading-snug text-slate-700">
              {body || <Placeholder>Your message appears here</Placeholder>}
            </p>
          </div>
          {hasImage ? (
            <span aria-label="With picture" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
              <Icon name="image" className="h-4 w-4" />
            </span>
          ) : null}
        </div>
      </div>

      <div aria-hidden="true" className="mt-auto flex items-center justify-between px-7 pb-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/60 text-slate-700 ring-1 ring-white">
          <Icon name="flashlight" className="h-4 w-4" />
        </span>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/60 text-slate-700 ring-1 ring-white">
          <Icon name="camera" className="h-4 w-4" />
        </span>
      </div>
      <HomeIndicator />
    </div>
  );
}

/** The message at the top of the app's notification list, unread. */
function Inbox({ title, body }) {
  return (
    <div className="flex min-h-[30rem] flex-col bg-slate-50">
      <StatusBar />
      <div className="mt-4 flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 pb-2.5">
        <Icon name="arrowLeft" className="h-4 w-4 text-slate-500" />
        <p className="flex-1 text-base font-bold text-slate-900">Notifications</p>
        <span className="text-[11px] font-semibold text-primary">Mark all read</span>
      </div>

      <div className="space-y-2 p-3">
        <div className="flex gap-2.5 rounded-xl bg-white p-3 shadow-sm ring-1 ring-primary/20">
          <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Icon name="bell" className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-start gap-2">
              <span className="min-w-0 flex-1 break-words text-[13px] font-semibold leading-snug text-slate-900">
                {title || <Placeholder>Your title appears here</Placeholder>}
              </span>
              <span aria-label="Unread" className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
            </p>
            <p className="mt-0.5 whitespace-pre-line break-words text-[13px] leading-snug text-slate-600">
              {body || <Placeholder>Your message appears here</Placeholder>}
            </p>
            <p className="mt-1.5 text-[11px] text-slate-400">Just now</p>
          </div>
        </div>
        {[0, 1].map((row) => (
          <div key={row} aria-hidden="true" className="flex gap-2.5 rounded-xl bg-white p-3 opacity-60 ring-1 ring-slate-200">
            <span className="h-9 w-9 shrink-0 rounded-xl bg-slate-100" />
            <div className="flex-1 space-y-1.5 pt-1">
              <span className="block h-2.5 w-3/4 rounded bg-slate-200" />
              <span className="block h-2 w-full rounded bg-slate-100" />
              <span className="block h-2 w-1/3 rounded bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
      <div className="mt-auto">
        <HomeIndicator />
      </div>
    </div>
  );
}

/**
 * The message drawn on a light-themed phone, the way a customer meets it: as a push on the
 * lock screen, or in the app's inbox. Text comes from the server's own preview, filled with
 * sample data, so what is shown here is exactly what would be sent.
 */
export function PhonePreview({ rendered, storeName = "DoorKart", opensLabel, imageUrl }) {
  const [view, setView] = useState("lock");

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Preview" className="grid grid-cols-2 gap-1 rounded-lg bg-bg p-1">
        {VIEWS.map((option) => (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={view === option.key}
            onClick={() => setView(option.key)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition",
              view === option.key ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg"
            )}>
            <Icon name={option.icon} className="h-3.5 w-3.5" />
            {option.label}
          </button>
        ))}
      </div>

      {/* A light, silver handset: frame, side buttons, and a camera pill over the screen. */}
      <div className="relative mx-auto w-full max-w-[17rem]">
        <span aria-hidden="true" className="absolute -left-[3px] top-24 h-8 w-[3px] rounded-l bg-slate-300" />
        <span aria-hidden="true" className="absolute -left-[3px] top-36 h-12 w-[3px] rounded-l bg-slate-300" />
        <span aria-hidden="true" className="absolute -right-[3px] top-28 h-14 w-[3px] rounded-r bg-slate-300" />
        <div className="rounded-[2.6rem] bg-gradient-to-b from-slate-100 to-slate-300 p-[7px] shadow-[0_18px_40px_rgba(15,23,42,0.18)] ring-1 ring-slate-300">
          <div className="relative overflow-hidden rounded-[2.2rem] ring-1 ring-slate-900/10">
            <span aria-hidden="true" className="absolute left-1/2 top-2 z-20 h-[18px] w-20 -translate-x-1/2 rounded-full bg-slate-900" />
            {view === "lock" ? (
              <LockScreen title={rendered?.pushTitle} body={rendered?.pushBody} storeName={storeName} hasImage={Boolean(imageUrl)} />
            ) : (
              <Inbox title={rendered?.title} body={rendered?.body} />
            )}
          </div>
        </div>
      </div>

      <div className="space-y-1 text-center text-xs text-muted">
        {opensLabel ? (
          <p className="flex items-center justify-center gap-1.5">
            <Icon name="arrowRight" className="h-3.5 w-3.5" /> Tapping it opens <strong className="text-fg">{opensLabel}</strong>
          </p>
        ) : null}
        {view === "lock" ? <p>On the lock screen, email, mobile and address are replaced with generic words.</p> : null}
      </div>
    </div>
  );
}
