/**
 * Every timestamp from the backend is UTC. The shop works in India, and the backend's
 * dashboard also counts "today" as an IST day, so every date shown in the panel goes
 * through here and is displayed in that one time zone, whatever the browser's setting is.
 */

export const SHOP_TIME_ZONE = 'Asia/Kolkata';

const dateTimeFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: SHOP_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: SHOP_TIME_ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function parse(iso) {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

// "2026-12-17": the Canadian English format is the ISO day, here computed in shop time.
const dayKeyFormat = new Intl.DateTimeFormat('en-CA', { timeZone: SHOP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** The shop's calendar day (IST) as YYYY-MM-DD, the form the backend's day filters take. */
export function shopDayKey(date = new Date()) {
  return dayKeyFormat.format(date);
}

/** "2026-12-17" -> "17 Dec 2026". */
export function formatDayKey(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day ?? '') ? dateFormat.format(new Date(`${day}T12:00:00+05:30`)) : '—';
}

/** "5 Oct 2026, 1:30 am", or "—" when there is no value. */
export function formatDateTime(iso) {
  const date = parse(iso);
  return date ? dateTimeFormat.format(date) : '—';
}

/** "5 Oct 2026", or "—" when there is no value. */
export function formatDate(iso) {
  const date = parse(iso);
  return date ? dateFormat.format(date) : '—';
}
