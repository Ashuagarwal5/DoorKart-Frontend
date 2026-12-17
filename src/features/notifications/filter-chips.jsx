import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';

/** The row under a filter panel listing each active filter, with one-click removal. */
export function FilterChips({ chips, onClearAll }) {
  if (chips.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
      <span className="text-xs text-muted">Showing:</span>
      {chips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          onClick={chip.clear}
          aria-label={`Remove filter ${chip.label}`}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/15">
          {chip.label}
          <Icon name="close" className="h-3 w-3" />
        </button>
      ))}
      <Button variant="ghost" onClick={onClearAll}>Clear all</Button>
    </div>
  );
}
