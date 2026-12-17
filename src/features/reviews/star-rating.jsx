import { Icon } from '@/components/ui/icons';
import { cn } from '@/utils/cn';

/** Five stars, the first `value` of them filled, read out as "4 out of 5 stars". */
export function StarRating({ value, className }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className={cn('inline-flex items-center gap-0.5', className)}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Icon key={star} name="star" className={cn('h-3.5 w-3.5', star <= value ? 'fill-current text-warning' : 'text-line')} />
      ))}
    </span>
  );
}

/** A rating picker: five star buttons that act as one radio group. */
export function StarPicker({ value, onChange, labelId }) {
  return (
    <div role="radiogroup" aria-labelledby={labelId} className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
          onClick={() => onChange(star)}
          className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-warning-soft">
          <Icon name="star" className={cn('h-6 w-6', star <= value ? 'fill-current text-warning' : 'text-line')} />
        </button>
      ))}
      <span className="ml-2 text-sm text-muted">{value} of 5</span>
    </div>
  );
}
