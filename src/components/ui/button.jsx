import { cn } from '@/utils/cn';

const VARIANTS = {
  primary: 'bg-primary text-on-primary shadow-sm hover:bg-primary-hover border-transparent',
  secondary: 'bg-surface text-fg hover:bg-bg border-line',
  danger: 'bg-danger text-white hover:opacity-90 border-transparent',
  ghost: 'bg-transparent text-muted hover:bg-bg hover:text-fg border-transparent',
};

const SIZES = {
  md: 'min-h-10 px-4 text-sm',
  sm: 'min-h-8 px-3 text-xs',
  icon: 'h-10 w-10 shrink-0',
  iconSm: 'h-8 w-8 shrink-0',
};

/** The button look, for links that should read as buttons. */
export function buttonClass({ variant = 'secondary', size = 'md', className } = {}) {
  return cn(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border font-semibold transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-50',
    SIZES[size],
    VARIANTS[variant],
    className
  );
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass({ variant, size, className })}
      {...rest}>
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent',
        className
      )}
    />
  );
}
