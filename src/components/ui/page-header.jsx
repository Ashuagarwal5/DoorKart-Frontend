import Link from 'next/link';
import { Icon } from '@/components/ui/icons';

export function PageHeader({
  title,
  description,
  actions,
  backHref,
  backLabel,
}) {
  return (
    <header className="mb-6">
      {backHref ? (
        <Link href={backHref} className="mb-2 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <Icon name="arrowLeft" className="h-4 w-4" /> {backLabel ?? 'Back'}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-fg">{title}</h1>
          {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
