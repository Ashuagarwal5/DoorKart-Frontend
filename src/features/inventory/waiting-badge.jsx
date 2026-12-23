import { Badge } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icons';

/** How many customers asked to be told when the product is back. Nothing while nobody waits. */
export function WaitingBadge({ count }) {
  if (!count) return null;
  return (
    <Badge tone="info">
      <Icon name="bell" className="mr-1 h-3 w-3" /> {count}
      <span className="sr-only"> {count === 1 ? 'customer' : 'customers'}</span>&nbsp;waiting
    </Badge>
  );
}
