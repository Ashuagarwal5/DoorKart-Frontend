import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { RETURN_BADGE_LABEL, RETURN_STATUS_TONE } from './return-labels';

/** A small badge for an order or customer that has a return or refund case; nothing when it has none. */
export function ReturnBadge({ returns, href }) {
  if (!returns?.state) return null;
  const text = returns.total > 1 ? `${RETURN_BADGE_LABEL[returns.state]} (${returns.total})` : RETURN_BADGE_LABEL[returns.state];
  const badge = <Badge tone={RETURN_STATUS_TONE[returns.state]}>{text}</Badge>;
  return href ? <Link href={href} className="inline-block" aria-label={text}>{badge}</Link> : badge;
}
