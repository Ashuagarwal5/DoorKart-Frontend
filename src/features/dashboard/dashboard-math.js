/** A round number at or above `value`, so the chart's gridlines read cleanly. */
export function niceMax(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 5, 10].find((multiple) => multiple * power >= value);
  return step * power;
}

/** "3 more than yesterday". `format` turns the size of the difference into text. */
export function compareWithYesterday(today, yesterday, format = String, than = 'yesterday') {
  const difference = today - yesterday;
  if (difference === 0) return { direction: 'same', text: `Same as ${than}` };
  const direction = difference > 0 ? 'up' : 'down';
  return { direction, text: `${format(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'} than ${than}` };
}

const dayFormat = (options) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...options });
const LONG = dayFormat({ weekday: 'short', day: 'numeric', month: 'short' });
const SHORT = dayFormat({ day: 'numeric', month: 'short' });
const WEEKDAY = dayFormat({ weekday: 'short' });

/** Labels for a shop day given as YYYY-MM-DD. It is already a day, so no time zone shifts it. */
export function dayLabels(day) {
  const date = new Date(`${day}T00:00:00Z`);
  return { long: LONG.format(date), short: SHORT.format(date), weekday: WEEKDAY.format(date) };
}

export const PERIODS = [
  { value: 'today', label: 'Today', days: 1, than: 'yesterday' },
  { value: 'week', label: '7 days', days: 7, than: 'the 7 days before' },
  { value: 'month', label: '30 days', days: 30, than: null },
];

/**
 * One figure over a period, from the daily sales (oldest first, today last): its total, the line
 * to draw beside it, and how it compares with the same length of time just before. Thirty days
 * is all the server sends, so the month has nothing earlier to compare with.
 */
export function periodFigure(days, key, period, format = String) {
  const total = (rows) => rows.reduce((sum, day) => sum + day[key], 0);
  const current = days.slice(-period.days);
  const value = total(current);
  const trend = days.slice(-Math.max(7, period.days)).map((day) => day[key]);
  const change = period.than
    ? compareWithYesterday(value, total(days.slice(-period.days * 2, -period.days)), format, period.than)
    : { direction: 'same', text: `${format(Math.round(value / period.days))} a day on average` };
  return { value, trend, change };
}
