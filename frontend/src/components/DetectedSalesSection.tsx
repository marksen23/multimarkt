import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { systemApi, type ConfirmDetectedSale, type DetectedSale } from '../api/system';
import { useToast } from './Toast';
import { detectedSaleSummary } from '../lib/detected-sale';
import { Button, Card, SectionLabel, inputClass } from '../ui';

export function DetectedSalesSection({
  itemId,
  onChanged,
  onCount,
}: {
  itemId?: string;
  onChanged?: () => void;
  onCount?: (count: number) => void;
}) {
  const toast = useToast();
  const [pending, setPending] = useState<DetectedSale[]>([]);
  const [unmatched, setUnmatched] = useState<DetectedSale[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const apply = useCallback(
    (next: { pending: DetectedSale[]; unmatched: DetectedSale[] }) => {
      const forItem = (row: DetectedSale) => (itemId ? row.itemId === itemId : true);
      const pendingRows = next.pending.filter(forItem);
      const unmatchedRows = itemId ? [] : next.unmatched;
      setPending(pendingRows);
      setUnmatched(unmatchedRows);
      onCount?.(pendingRows.length);
      setLoaded(true);
    },
    [itemId, onCount],
  );

  const reload = useCallback(() => {
    return systemApi
      .ebayOrders()
      .then(apply)
      .catch(() => setLoaded(true));
  }, [apply]);

  useEffect(() => {
    let active = true;
    systemApi
      .ebayOrders()
      .then((next) => {
        if (active) apply(next);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [apply]);

  const confirm = async (sale: DetectedSale, body?: ConfirmDetectedSale) => {
    setBusyId(sale.id);
    try {
      const result = await systemApi.confirmDetectedSale(sale.id, body);
      toast(confirmText(result.outcome), result.outcome === 'CONFLICT' ? 'error' : 'success');
      void reload();
      onChanged?.();
    } catch (caught) {
      toast(caught instanceof ApiRequestError ? caught.body.message : 'Der Verkauf konnte nicht gespeichert werden.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const dismiss = async (sale: DetectedSale) => {
    setBusyId(sale.id);
    try {
      await systemApi.dismissDetectedSale(sale.id);
      toast('Vorschlag ignoriert. Der Artikel bleibt.', 'success');
      void reload();
      onChanged?.();
    } catch (caught) {
      toast(caught instanceof ApiRequestError ? caught.body.message : 'Der Vorschlag konnte nicht ignoriert werden.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (!loaded || (pending.length === 0 && unmatched.length === 0)) return null;

  return (
    <section aria-label="Verkauf erkannt" className="space-y-3">
      {pending.length > 0 && (
        <>
          <SectionLabel>Verkauf erkannt · {pending.length}</SectionLabel>
          <div className="space-y-2">
            {pending.map((sale) => (
              <PendingSaleCard
                key={sale.id}
                sale={sale}
                busy={busyId === sale.id}
                showItemLink={Boolean(sale.itemId && !itemId)}
                onConfirm={(body) => void confirm(sale, body)}
                onDismiss={() => void dismiss(sale)}
              />
            ))}
          </div>
        </>
      )}
      {unmatched.length > 0 && (
        <>
          <SectionLabel>eBay ohne Artikel · {unmatched.length}</SectionLabel>
          <div className="space-y-2">
            {unmatched.map((sale) => (
              <Card key={sale.id} className="p-4 space-y-2">
                <p className="text-body font-semibold text-ink">{sale.title || 'eBay-Bestellung'}</p>
                <p className="text-label font-normal text-ink-muted">{detectedSaleSummary(sale)}</p>
                <p className="text-micro text-ink-faint">Bestellung {sale.ebayOrderId} · keine passende Anzeige</p>
                <Button size="sm" variant="ghost" loading={busyId === sale.id} onClick={() => void dismiss(sale)}>
                  Ignorieren
                </Button>
              </Card>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function PendingSaleCard({
  sale,
  busy,
  showItemLink,
  onConfirm,
  onDismiss,
}: {
  sale: DetectedSale;
  busy: boolean;
  showItemLink: boolean;
  onConfirm: (body?: ConfirmDetectedSale) => void;
  onDismiss: () => void;
}) {
  const [fee, setFee] = useState(sale.marketplaceFeeEur == null ? '' : String(sale.marketplaceFeeEur));
  const [shipping, setShipping] = useState('');
  const [feeTouched, setFeeTouched] = useState(false);
  const [shippingTouched, setShippingTouched] = useState(false);

  const confirm = () => {
    const body: ConfirmDetectedSale = {};
    if (feeTouched) {
      const parsed = parseAmount(fee);
      if (parsed == null) return;
      body.feeEur = parsed;
      body.feeSource = 'actual';
    }
    if (shippingTouched) {
      const parsed = parseAmount(shipping);
      if (parsed == null) return;
      body.shippingEur = parsed;
      body.shippingSource = 'actual';
    }
    onConfirm(Object.keys(body).length > 0 ? body : undefined);
  };

  return (
    <Card className="p-4 space-y-3">
      <div className="space-y-1">
        <p className="text-body font-semibold text-ink">{sale.itemTitle || sale.title || 'eBay-Bestellung'}</p>
        <p className="text-label font-normal text-ink-muted">{detectedSaleSummary(sale)}</p>
        <p className="text-micro text-ink-faint">Bestellung {sale.ebayOrderId}</p>
      </div>
      <details className="rounded-control border border-line">
        <summary className="cursor-pointer list-none flex items-center min-h-11 px-3 py-2 text-label text-ink-muted outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
          Gebühr und Versand anpassen
        </summary>
        <div className="px-3 pb-3 space-y-2">
          <p className="text-micro text-ink-faint">
            Ohne Änderung bleibt die eBay-Gebühr echt, falls sie da ist, sonst geschätzt. Versand ohne Eingabe bleibt der
            Käufer-Versand, als Schätzung deiner Kosten.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="block text-micro uppercase text-ink-faint">Gebühr € · echt</span>
              <input
                value={fee}
                inputMode="decimal"
                onChange={(event) => {
                  setFeeTouched(true);
                  setFee(event.target.value);
                }}
                className={inputClass}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-micro uppercase text-ink-faint">Deine Versandkosten €</span>
              <input
                value={shipping}
                inputMode="decimal"
                placeholder="0"
                onChange={(event) => {
                  setShippingTouched(true);
                  setShipping(event.target.value);
                }}
                className={inputClass}
              />
            </label>
          </div>
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button variant="soft" size="sm" icon="check" loading={busy} onClick={confirm}>
          Verkauf bestätigen
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onDismiss}>
          Ignorieren
        </Button>
        {showItemLink && sale.itemId && (
          <Link to={`/items/${sale.itemId}`} className="inline-flex items-center h-11 sm:h-8 px-3 text-label text-accent">
            Artikel
          </Link>
        )}
      </div>
    </Card>
  );
}

function parseAmount(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (normalized === '') return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100) / 100;
}

function confirmText(outcome: string): string {
  if (outcome === 'CONFLICT') return 'Zwei Verkäufe erkannt. Bitte den Konflikt auf dem Artikel auflösen.';
  if (outcome === 'SOLD') return 'Verkauf gespeichert.';
  if (outcome === 'ALREADY_RESOLVED') return 'Der Artikel ist schon verkauft.';
  return 'Der Vorschlag ist gespeichert.';
}
