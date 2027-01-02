import type { IssueSeverity, PriceTier } from '../../api/types';
import { Icon } from '../../ui';
import type { CopyState } from './useCopy';

export function PriceTierLabel({ tier }: { tier: PriceTier }) {
  const config: Record<PriceTier, { label: string; className: string }> = {
    BELOW_MARKET: { label: 'unter Markt', className: 'text-accent' },
    MARKET: { label: 'marktüblich', className: 'text-ink-muted' },
    ABOVE_MARKET: { label: 'über Median', className: 'text-warning' },
    PREMIUM: { label: 'Premium', className: 'text-danger' },
  };
  const c = config[tier];
  return <span className={`font-semibold ${c.className}`}>{c.label}</span>;
}

export function QualityBadge({ score }: { score: number }) {
  const cls = score >= 80 ? 'bg-accent-soft text-accent' : score >= 55 ? 'bg-warning-soft text-warning' : 'bg-danger-soft text-danger';
  return (
    <span className={`text-micro shrink-0 whitespace-nowrap rounded-full px-2 h-5 inline-flex items-center tabular-nums ${cls}`} title="Beschreibungsqualität (0–100)">
      Q {score}
    </span>
  );
}

export function SeverityDot({ severity }: { severity: IssueSeverity }) {
  const cls = severity === 'ERROR' ? 'bg-danger' : severity === 'WARNING' ? 'bg-warning' : 'bg-ink-faint';
  return <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${cls}`} aria-hidden="true" />;
}

export function CopyButton({ state, onClick }: { state: CopyState; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`tw-tap inline-flex items-center gap-1 text-label ${
        state === 'copied' ? 'text-accent' : state === 'error' ? 'text-danger' : 'text-ink-muted hover:text-accent'
      }`}
    >
      <Icon name={state === 'copied' ? 'check' : 'copy'} size={14} />
      {state === 'copied' ? 'Kopiert' : state === 'error' ? 'Fehler' : 'Kopieren'}
    </button>
  );
}

export function SkeletonLine({ className }: { className?: string }) {
  return <div className={`bg-line animate-pulse ${className ?? ''}`} />;
}
