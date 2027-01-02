import { useEffect, useState } from 'react';
import { ApiRequestError } from '../api/client';
import { salesApi, type EbayShipment } from '../api/sales';
import type { Item } from '../api/types';
import { carrierLabel, EBAY_CARRIERS, trackingDiffers } from '../lib/ebay-shipment';
import { Button, Field, inputClass, Notice } from '../ui';
import { useToast } from './Toast';

/** Meldet die gespeicherte Sendungsnummer an eBay. Erscheint nur bei einer bestätigten eBay-Bestellung. */
export function EbayShipmentPanel({ item }: { item: Item }) {
  const toast = useToast();
  const [shipment, setShipment] = useState<EbayShipment | null>(null);
  const [carrier, setCarrier] = useState('DHL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    salesApi
      .ebayShipment(item.id)
      .then((result) => active && setShipment(result))
      .catch((e: unknown) => active && setError(errorText(e)));
    return () => {
      active = false;
    };
  }, [item.id]);

  const report = async () => {
    setBusy(true);
    setError(null);
    try {
      setShipment(await salesApi.reportEbayShipment(item.id, carrier));
      toast('An eBay gemeldet.', 'success');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!shipment) return error ? <Notice tone="warning">{error}</Notice> : null;

  return (
    <div className="border-t border-line pt-3 space-y-3">
      {shipment.reportedAt ? (
        <>
          <p className="text-label font-normal text-ink-muted">
            {['An eBay gemeldet', carrierLabel(shipment.carrier), shipment.trackingNumber].filter(Boolean).join(' · ')}
          </p>
          {trackingDiffers(item.trackingNumber, shipment.trackingNumber) && (
            <Notice tone="warning">Bei eBay steht eine andere Nummer. Ändere sie dort in der Bestellung.</Notice>
          )}
        </>
      ) : item.trackingNumber ? (
        <>
          <Field label="Versanddienst" hint="eBay zeigt dem Käufer danach die Sendungsnummer.">
            <select value={carrier} onChange={(event) => setCarrier(event.target.value)} className={inputClass}>
              {EBAY_CARRIERS.map((entry) => (
                <option key={entry.code} value={entry.code}>
                  {entry.label}
                </option>
              ))}
            </select>
          </Field>
          <Button variant="soft" loading={busy} disabled={busy} onClick={() => void report()}>
            An eBay melden
          </Button>
        </>
      ) : (
        <p className="text-label font-normal text-ink-muted">Mit Sendungsnummer kannst du den Versand hier an eBay melden.</p>
      )}
      {error && <Notice tone="warning">{error}</Notice>}
    </div>
  );
}

function errorText(error: unknown): string {
  return error instanceof ApiRequestError ? error.body.message : 'eBay-Versand ließ sich nicht laden.';
}
