/**
 * A label that appears at once on hover or keyboard focus. It is only visual: the control
 * inside must carry its own aria-label. It opens to the left, so it fits at a table's edge.
 */
export function Tooltip({ label, children }) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span aria-hidden="true" className="pointer-events-none absolute bottom-full right-0 z-30 mb-1.5 hidden whitespace-nowrap rounded-md bg-fg px-2 py-1 text-xs font-medium text-surface shadow-md group-hover/tip:block group-has-[:focus-visible]/tip:block">
        {label}
      </span>
    </span>
  );
}
