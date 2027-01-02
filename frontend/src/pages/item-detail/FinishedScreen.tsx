import { useEffect, useState } from 'react';
import { itemsApi } from '../../api/items';
import { listingsApi } from '../../api/listings';
import type { ItemDetail, SaleEvent } from '../../api/types';
import { HandoverCard } from '../../components/HandoverCard';
import { SaleResultPanel } from '../../components/SaleResultPanel';
import { formatEuro } from '../../lib/format';
import { portalLabel } from '../../margin/sale-closeout';
import { ActionBar, Button, ButtonLink, Card, Icon, Notice } from '../../ui';

export function FinishedScreen({
  detail,
  busy,
  run,
  onRecordSale,
  onChanged,
}: {
  detail: ItemDetail;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  onRecordSale: (draft: Parameters<typeof itemsApi.recordSaleCloseout>[1]) => Promise<void>;
  onChanged: () => void;
}) {
  const { item, photos, listings } = detail;
  const [saleEvents, setSaleEvents] = useState<SaleEvent[] | null>(null);

  useEffect(() => {
    if (item.status === 'SOLD') {
      itemsApi.saleEvents(item.id).then(setSaleEvents).catch(() => setSaleEvents([]));
    }
  }, [item.id, item.status]);

  const sold = item.status === 'SOLD';
  const stillOnline = listings.flatMap((listing) =>
    listing.projections.filter((projection) => projection.status === 'CANCEL_PENDING'),
  );
  const thumbnail = photos[0]?.url ?? null;
  const listing = listings[0] ?? null;
  const winner = saleEvents?.find((e) => e.isWinner === true) ?? null;
  const soldPrice = item.saleProceedsEur ?? winner?.reportedPrice ?? listing?.sellingPrice ?? null;
  const dateSource = item.saleDate
    ? `${item.saleDate}T12:00:00Z`
    : (winner?.reportedAt ?? item.soldAt ?? item.updatedAt);
  const date = new Date(dateSource).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' });

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        {thumbnail && <img src={thumbnail} alt="" className="w-full h-44 object-cover" />}
        <div className="p-5 flex items-center gap-4">
          <span
            className={`w-12 h-12 rounded-full flex items-center justify-center ${sold ? 'bg-phase-done text-phase-done-ink' : 'bg-phase-archive-soft text-phase-archive'}`}
          >
            <Icon name={sold ? 'check' : 'x'} size={22} strokeWidth={2.6} />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-title text-ink">{sold ? 'Verkauft' : item.status === 'ARCHIVED' ? 'Archiviert' : 'Storniert'}</p>
            <p className="text-label font-normal text-ink-faint">{date}</p>
          </div>
          {sold && soldPrice !== null && (
            <div className="text-right">
              <p className="text-label font-normal text-ink-faint">Erlös</p>
              <p className="text-display text-accent tabular-nums">{formatEuro(soldPrice)}</p>
            </div>
          )}
        </div>
      </Card>
      {sold && stillOnline.length > 0 && (
        <Notice tone="warning">
          <p className="font-semibold">Noch woanders online</p>
          <p className="font-normal mt-1">
            Der Artikel ist verkauft. Diese Anzeigen laufen noch und sollten weg, sonst verkaufst du ihn ein zweites Mal.
          </p>
          <ul className="mt-3 space-y-2">
            {stillOnline.map((projection) => (
              <li key={projection.id} className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-normal">{portalLabel(projection.marketplaceId)}</span>
                <span className="flex gap-1.5">
                  {projection.canEndViaApi && (
                    <Button
                      variant="soft"
                      size="sm"
                      loading={busy}
                      disabled={busy}
                      onClick={() => void run(() => listingsApi.confirmCancellation(projection.id))}
                    >
                      Auf eBay beenden
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={projection.canEndViaApi ? 'ghost' : 'secondary'}
                    loading={busy}
                    disabled={busy}
                    onClick={() => void run(() => listingsApi.confirmCancellation(projection.id, true))}
                  >
                    Ich habe sie beendet
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Notice>
      )}
      {sold && <HandoverCard key={`${item.handoverStatus}|${item.trackingNumber ?? ''}`} item={item} busy={busy} run={run} />}
      {sold && <SaleResultPanel item={item} busy={busy} onRecord={onRecordSale} onChanged={onChanged} />}
      {item.status === 'CANCELLED' && (
        <Card className="p-4 space-y-3">
          <p className="text-body text-ink-muted">
            Fotos und Angaben sind noch da. Nach dem Zurückholen prüfst du den Artikel einmal neu.
          </p>
          <Button variant="secondary" loading={busy} onClick={() => void run(() => itemsApi.restore(item.id))}>
            Artikel zurückholen
          </Button>
        </Card>
      )}
      <ActionBar>
        <ButtonLink to="/new" size="lg" icon="camera" variant={sold && item.handoverStatus === 'open' ? 'secondary' : 'primary'}>
          Nächsten Artikel erfassen
        </ButtonLink>
      </ActionBar>
    </div>
  );
}
