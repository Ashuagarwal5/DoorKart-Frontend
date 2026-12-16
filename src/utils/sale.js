/**
 * Helpers for a product's timed sale. A sale is stored as exact moments (ISO strings from the
 * server), while the form edits them as local "YYYY-MM-DDTHH:mm" text, which is what a
 * datetime-local box reads and writes.
 */

const pad = (number) => String(number).padStart(2, '0');

/** A Date as local "YYYY-MM-DDTHH:mm" text, or '' for nothing. */
export function toLocalInput(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Local "YYYY-MM-DDTHH:mm" text as a Date, or null when blank or not a date. */
export function parseLocalInput(text) {
  if (!text || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Milliseconds as "2d 04h", "07h 59m" or "12m 05s": the two biggest units that still matter. */
export function formatRemaining(milliseconds) {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}d ${pad(hours)}h`;
  if (hours > 0) return `${pad(hours)}h ${pad(minutes)}m`;
  return `${pad(minutes)}m ${pad(seconds)}s`;
}

/** "8 hours", "1 day 4 hours" for the gap between two moments. */
export function describeLength(milliseconds) {
  const totalMinutes = Math.round(milliseconds / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days) parts.push(`${days} day${days === 1 ? '' : 's'}`);
  if (hours) parts.push(`${hours} hour${hours === 1 ? '' : 's'}`);
  if (minutes && !days) parts.push(`${minutes} min`);
  return parts.join(' ') || 'under a minute';
}

/** Where a sale stands now: 'scheduled', 'active' or 'ended'. */
export function saleState(startsAt, endsAt, now = new Date()) {
  if (now < startsAt) return 'scheduled';
  return now < endsAt ? 'active' : 'ended';
}
