import type { AnkaufListing, DealScore } from '../../api/types';
import { formatEuro } from '../../lib/format';
import { Button, Card, Icon } from '../../ui';

const PLATFORM_LABELS: Record<string, string> = {
  KLEINANZEIGEN: 'Kleinanzeigen',
  EBAY: 'eBay',
  VINTED: 'Vinted',
  FACEBOOK: 'Facebook',
  SONSTIGE: 'Sonstige',
};

const PLATFORM_COLORS: Record<string, string> = {
  KLEINANZEIGEN: '#0ca35a',
  EBAY: '#e53238',
  VINTED: '#09b1ba',
  FACEBOOK: '#1877f2',
  SONSTIGE: '#6b7280',
};

const SCORE_CONFIG: Record<DealScore, { label: string; color: string }> = {
  SEHR_GUT: { label: 'Sehr gutes Angebot', color: 'text-accent bg-accent-soft border-accent/30' },
  GUT: { label: 'Gutes Angebot', color: 'text-phase-capture bg-phase-capture-soft border-phase-capture/30' },
  FAIR: { label: 'Fairer Preis', color: 'text-ink-muted bg-surface border-line' },
  TEUER: { label: 'Überteuert', color: 'text-danger bg-danger-soft border-danger/30' },
};

export function ListingCard({
  listing,
  note,
  adopting,
  onAdopt,
}: {
  listing: AnkaufListing;
  note?: string;
  adopting: boolean;
  onAdopt: () => void;
}) {
  const score = listing.dealScore;
  const scoreConfig = score ? SCORE_CONFIG[score] : null;
  const platformColor = PLATFORM_COLORS[listing.platform] ?? '#6b7280';
  const platformLabel = PLATFORM_LABELS[listing.platform] ?? listing.platform;

  return (
    <Card className="p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <p className="text-body font-semibold text-ink leading-snug flex-1">{listing.title}</p>
        <div className="flex flex-col items-end gap-1 shrink-0">
          {listing.conditionUncertain && (
            <span className="text-label px-2 py-0.5 rounded-full border text-warning bg-warning-soft border-warning/30">
              Zustand unsicher
            </span>
          )}
          {scoreConfig && (
            <span className={`text-label px-2 py-0.5 rounded-full border ${scoreConfig.color}`}>
              {scoreConfig.label}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <span className="text-title text-ink tabular-nums">{formatEuro(listing.price)}</span>
        {listing.priceVsMarketPct !== null && (
          <span
            className={`text-label tabular-nums ${listing.priceVsMarketPct < 0 ? 'text-accent' : 'text-danger'}`}
          >
            {listing.priceVsMarketPct > 0 ? '+' : ''}
            {listing.priceVsMarketPct} % zum Marktpreis
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div aria-hidden="true" className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: platformColor }} />
          <span className="text-label font-normal text-ink-muted">{platformLabel}</span>
          <span className="text-ink-faint">·</span>
          <span className="text-label font-normal text-ink-faint truncate">
            {listing.condition ?? 'Keine Zustandsangabe'}
          </span>
        </div>
        {listing.url ? (
          <a
            href={listing.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${listing.title} auf ${platformLabel} ansehen`}
            className="inline-flex items-center gap-1 text-label text-accent hover:text-accent-hover shrink-0"
          >
            Anzeige
            <Icon name="external" size={13} />
          </a>
        ) : (
          <span className="text-label font-normal text-ink-faint shrink-0">Kein Link</span>
        )}
      </div>
      {note && <p className="text-label font-normal text-ink-faint tabular-nums">{note}</p>}
      <Button variant="soft" block size="sm" loading={adopting} disabled={adopting} onClick={onAdopt}>
        Als Einkauf übernehmen
      </Button>
    </Card>
  );
}
