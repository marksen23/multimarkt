import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiRequestError } from '../api/client';
import { systemApi, type DetectedSale } from '../api/system';
import { useToast } from './Toast';
import { detectedSaleSummary } from '../lib/detected-sale';
import { Button, Card, SectionLabel } from '../ui';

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

  const confirm = async (sale: DetectedSale) => {
    setBusyId(sale.id);
    try {
      const result = await systemApi.confirmDetectedSale(sale.id);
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
              <Card key={sale.id} className="p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-body font-semibold text-ink">{sale.itemTitle || sale.title || 'eBay-Bestellung'}</p>
                  <p className="text-label font-normal text-ink-muted">{detectedSaleSummary(sale)}</p>
                  <p className="text-micro text-ink-faint">Bestellung {sale.ebayOrderId}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" icon="check" loading={busyId === sale.id} onClick={() => void confirm(sale)}>
                    Verkauf bestätigen
                  </Button>
                  <Button size="sm" variant="ghost" disabled={busyId === sale.id} onClick={() => void dismiss(sale)}>
                    Ignorieren
                  </Button>
                  {sale.itemId && !itemId && (
                    <Link to={`/items/${sale.itemId}`} className="inline-flex items-center h-8 px-3 text-label text-accent">
                      Artikel
                    </Link>
                  )}
                </div>
              </Card>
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

function confirmText(outcome: string): string {
  if (outcome === 'CONFLICT') return 'Zwei Verkäufe erkannt. Bitte den Konflikt auf dem Artikel auflösen.';
  if (outcome === 'SOLD') return 'Verkauf gespeichert.';
  if (outcome === 'ALREADY_RESOLVED') return 'Der Artikel ist schon verkauft.';
  return 'Der Vorschlag ist gespeichert.';
}
