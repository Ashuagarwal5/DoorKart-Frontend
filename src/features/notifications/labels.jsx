import { Badge } from '@/components/ui/badge';
import { SHOP_TIME_ZONE } from '@/utils/date';

const STATUS_TONE = {
  PENDING: 'warning',
  PROCESSING: 'info',
  SENT: 'success',
  FAILED: 'danger',
  SKIPPED: 'neutral',
};

export const STATUS_LABEL = {
  PENDING: 'Pending',
  PROCESSING: 'Processing',
  SENT: 'Sent to FCM',
  FAILED: 'Failed',
  SKIPPED: 'Skipped',
};

export const STATUSES = ['PENDING', 'PROCESSING', 'SENT', 'FAILED', 'SKIPPED'];

export function NotificationStatusBadge({ status }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

/** What each status means. "Sent" is provider acceptance, never confirmed device delivery. */
export const STATUS_HINT =
  '“Sent to FCM” means Firebase accepted the message. It does not confirm that a device received or showed it.';

const ERROR_LABEL = {
  NO_DEVICE: 'No registered device',
  DEVICE_INVALID: 'Device registration expired',
  PUSH_DISABLED: 'Push notifications are turned off',
  NOT_CONFIGURED: 'Firebase is not configured',
  AUTH: 'Firebase rejected the credentials',
  QUOTA: 'Rate limited by Firebase',
  UNAVAILABLE: 'Firebase temporarily unavailable',
  NETWORK: 'Could not reach Firebase',
  INVALID_PAYLOAD: 'Message rejected by Firebase',
  INVALID_TOKEN: 'Invalid device token',
  UNREGISTERED: 'Device unregistered',
  SENDER_MISMATCH: 'Device belongs to another Firebase project',
  INTERNAL: 'Internal error',
  UNKNOWN: 'Unknown error',
};

export const errorLabel = (category) => (category ? (ERROR_LABEL[category] ?? category) : '—');

/** A shop calendar day (IST) as YYYY-MM-DD, `daysAgo` days before today. */
export function shopDay(daysAgo = 0) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: SHOP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(Date.now() - daysAgo * 86_400_000));
}

/** A link to the history list with filters; `last7` matches the overview's seven-day counts. */
export function historyHref({ status, last7 = false } = {}) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (last7) params.set('from', shopDay(6));
  const text = params.toString();
  return text ? `/notifications/history?${text}` : '/notifications/history';
}

/** The connection's state in one line, with the facts under it. Never shows the saved key. */
export function connectionState(config) {
  if (!config.configured) return { tone: 'neutral', label: 'Not configured', text: 'Add Firebase credentials to start sending push notifications.' };
  if (!config.isEnabled) return { tone: 'warning', label: 'Push off', text: `Credentials saved for ${config.projectId}, but push notifications are off.` };
  return { tone: 'success', label: 'Connected', text: `Connected to project ${config.projectId}. Push notifications are on.` };
}
