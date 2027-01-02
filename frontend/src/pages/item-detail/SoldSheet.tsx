import { useEffect, useState } from 'react';
import { listingsApi } from '../../api/listings';
import { itemsApi } from '../../api/items';
import { systemApi, type DetectedSale } from '../../api/system';
import type { ItemDetail } from '../../api/types';
import { SaleCloseoutForm } from '../../components/SaleCloseoutForm';
import { portalLabel } from '../../margin/sale-closeout';
import { reservationOf } from '../../lib/reservation';
import { Sheet } from '../../ui';

export function SoldSheet({
  open,
  onClose,
  detail,
  busy,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  detail: ItemDetail;
  busy: boolean;
  onConfirm: (fn: () => Promise<unknown>) => void;
}) {
  const online = detail.listings.flatMap((l) =>
    l.projections.filter((p) => p.status === 'ONLINE').map((p) => ({ p, listing: l })),
  );
  const [proposalState, setProposalState] = useState<{ itemId: string; proposal: DetectedSale | null } | null>(null);
  const proposalReady = !open || proposalState?.itemId === detail.item.id;
  const proposal = proposalReady ? (proposalState?.proposal ?? null) : null;
  useEffect(() => {
    if (!open) return;
    let active = true;
    systemApi
      .ebayOrders()
      .then((next) => {
        if (!active) return;
        setProposalState({
          itemId: detail.item.id,
          proposal: next.pending.find((row) => row.itemId === detail.item.id) ?? null,
        });
      })
      .catch(() => {
        if (active) setProposalState({ itemId: detail.item.id, proposal: null });
      });
    return () => {
      active = false;
    };
  }, [open, detail.item.id]);

  const priceByPortal: Record<string, number> = {};
  for (const { p, listing } of online) {
    priceByPortal[portalLabel(p.marketplaceId)] = p.suggestedPrice ?? listing.sellingPrice;
  }
  if (proposal) priceByPortal.eBay = proposal.salePriceEur;
  const fallbackPrice = detail.listings[0]?.sellingPrice ?? null;
  const initialPortal = proposal ? 'eBay' : online[0] ? portalLabel(online[0].p.marketplaceId) : 'Kleinanzeigen';
  const initialProceeds = proposal?.salePriceEur ?? priceByPortal[initialPortal] ?? fallbackPrice;

  return (
    <Sheet open={open} onClose={onClose} title="Verkauft">
      {open && proposalReady && (
        <div className="space-y-3">
          <p className="text-label font-normal text-ink-muted">
            {proposal
              ? 'Preis, Datum und Käufer kommen aus der eBay-Bestellung. Die Gebühr ist echt, wenn eBay sie schickt, sonst geschätzt. Versand sind deine Kosten, nicht der Betrag des Käufers.'
              : 'Preis und Kanal sind vorausgefüllt. Speichern reicht, den Rest kannst du offen lassen.'}
          </p>
          {online.length > 0 && (
            <p className="text-label font-normal text-ink-muted">
              Anzeigen, die woanders noch laufen, werden danach zum Beenden vorgemerkt.
            </p>
          )}
          <SaleCloseoutForm
            key={proposal?.id ?? 'manual'}
            initialProceeds={initialProceeds}
            initialPortal={initialPortal}
            initialSoldOn={proposal?.soldOn}
            initialBuyer={proposal ? proposal.buyer : reservationOf(detail.item)?.reservedFor}
            initialFee={proposal?.marketplaceFeeEur}
            initialFeeSource={proposal?.marketplaceFeeEur != null ? 'actual' : null}
            initialShipping={proposal?.shippingEur}
            buyerShippingEur={proposal?.shippingEur}
            priceByPortal={priceByPortal}
            pickupOnly={detail.item.pickupOnly}
            purchasePriceEur={detail.item.purchasePriceEur}
            showProfit
            busy={busy}
            submitLabel="Verkauf speichern"
            submitVariant="primary"
            onSubmit={(draft) => {
              const match = online.find(({ p }) => portalLabel(p.marketplaceId) === draft.portal);
              if (proposal && match?.p.id === proposal.projectionId) {
                onConfirm(() => systemApi.confirmDetectedSale(proposal.id, draft));
                return;
              }
              if (match) onConfirm(() => listingsApi.markSold(match.p.id, draft));
              else onConfirm(() => itemsApi.markSold(detail.item.id, draft));
            }}
            onCancel={onClose}
          />
        </div>
      )}
    </Sheet>
  );
}
