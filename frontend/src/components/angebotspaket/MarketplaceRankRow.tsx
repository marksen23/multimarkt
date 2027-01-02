import type { MarketplaceRecommendation, ProjectionLifecycleState } from '../../api/types';
import { Button, Card, Icon, PhaseBadge, Spinner } from '../../ui';
import { TEXT_CONFIGS, TIME_LABEL, type TextLoadState } from './model';

export function MarketplaceRankRow({
  rec,
  draftState,
  cardStatus,
  onLoadText,
}: {
  rec: MarketplaceRecommendation;
  draftState: TextLoadState | undefined;
  cardStatus: ProjectionLifecycleState | undefined;
  onLoadText: () => void;
}) {
  const isBuyback = rec.type === 'BUYBACK';
  const canLoadText = !isBuyback && rec.marketplace in TEXT_CONFIGS;
  const scoreClass =
    rec.score >= 75
      ? 'bg-accent-soft text-accent'
      : rec.score >= 50
        ? 'bg-warning-soft text-warning'
        : 'bg-surface-hover text-ink-faint';

  return (
    <Card className="px-3 py-3 flex items-start gap-3">
      <span className={`w-10 h-10 rounded-control shrink-0 flex items-center justify-center text-label tabular-nums ${scoreClass}`} title="Eignung (0–100)">
        {rec.score}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap">
          <span className="text-body font-semibold text-ink">{rec.label}</span>
          {isBuyback && <span className="text-micro uppercase text-ink-faint">Ankauf</span>}
          <span className="text-label font-normal text-ink-faint">{TIME_LABEL[rec.estimatedTimeToSale]}</span>
          {rec.feePercent > 0 && <span className="text-label font-normal text-warning">{rec.feePercent} % Gebühr</span>}
        </div>
        {rec.reasons[0] && <p className="text-label font-normal text-ink-muted mt-0.5">{rec.reasons[0]}</p>}
        {rec.cautions[0] && <p className="text-label font-normal text-warning mt-0.5">{rec.cautions[0]}</p>}
      </div>
      <div className="shrink-0 self-center">
        {isBuyback ? (
          <a href={rec.listingUrl} target="_blank" rel="noopener noreferrer" className="tw-tap inline-flex items-center gap-1 text-label text-ink-muted hover:text-accent">
            Website <Icon name="external" size={13} />
          </a>
        ) : cardStatus && cardStatus !== 'DRAFT' ? (
          <PhaseBadge status={cardStatus} />
        ) : draftState === 'loaded' ? (
          <span className="inline-flex items-center gap-1 text-label text-accent">
            <Icon name="check" size={14} strokeWidth={2.6} /> Text
          </span>
        ) : draftState === 'loading' ? (
          <span className="inline-flex items-center gap-1.5 text-label text-ink-faint"><Spinner />Lädt…</span>
        ) : canLoadText ? (
          <Button variant="ghost" size="sm" onClick={onLoadText}>
            Text erzeugen
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
