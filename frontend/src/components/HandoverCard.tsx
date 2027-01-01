import { useState } from 'react';
import { salesApi, type HandoverUpdate } from '../api/sales';
import type { Item } from '../api/types';
import { doneStatus, handoverToast } from '../lib/handover-list';
import { Button, Card, Field, inputClass } from '../ui';
import { EbayShipmentPanel } from './EbayShipmentPanel';
import { useToast } from './Toast';

/** Versand oder Übergabe am verkauften Artikel, mit freiwilliger Sendungsnummer. */
export function HandoverCard({
  item,
  busy,
  run,
}: {
  item: Item;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const toast = useToast();
  const [tracking, setTracking] = useState(item.trackingNumber ?? '');
  const status = item.handoverStatus;
  const suggested = doneStatus(item.pickupOnly || item.logisticsBulky ? 'pickup' : 'shipping');

  const update = (body: HandoverUpdate) =>
    void run(async () => {
      const result = await salesApi.updateHandover(item.id, body);
      toast(handoverToast(body.status, result.itemIds.length), 'success');
    });

  const on = item.handedOverAt
    ? ` am ${new Date(item.handedOverAt).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin' })}`
    : '';
  const heading = {
    shipped: `Verschickt${on}`,
    picked_up: `Übergeben${on}`,
    open: suggested === 'picked_up' ? 'Noch nicht übergeben' : 'Noch nicht verschickt',
    unknown: 'Versand nicht erfasst',
  }[status];

  return (
    <Card className="p-4 space-y-3">
      <div>
        <p className="text-micro uppercase text-ink-faint">Versand</p>
        <p className="text-body font-semibold text-ink mt-1">{heading}</p>
        {status === 'open' && (
          <p className="text-label font-normal text-ink-muted">Lagerort: {item.storageLocation ?? 'nicht eingetragen'}</p>
        )}
        {status === 'unknown' && (
          <p className="text-label font-normal text-ink-muted">Der Verkauf ist älter als diese Funktion.</p>
        )}
      </div>
      {(status === 'open' || status === 'shipped') && (
        <Field label="Sendungsnummer (optional)">
          <input
            type="text"
            enterKeyHint="done"
            maxLength={80}
            value={tracking}
            onChange={(event) => setTracking(event.target.value)}
            className={inputClass}
          />
        </Field>
      )}
      <div className="flex flex-wrap gap-2">
        {status === 'open' && (
          <>
            <Button
              variant={suggested === 'shipped' ? 'primary' : 'secondary'}
              disabled={busy}
              onClick={() => update({ status: 'shipped', trackingNumber: tracking.trim() || null })}
            >
              Verschickt
            </Button>
            <Button
              variant={suggested === 'picked_up' ? 'primary' : 'secondary'}
              disabled={busy}
              onClick={() => update({ status: 'picked_up' })}
            >
              Übergeben
            </Button>
          </>
        )}
        {status === 'shipped' && (
          <Button
            variant="secondary"
            disabled={busy || tracking.trim() === (item.trackingNumber ?? '')}
            onClick={() => update({ status: 'shipped', trackingNumber: tracking.trim() || null })}
          >
            Nummer speichern
          </Button>
        )}
        {status !== 'open' && (
          <Button variant="ghost" disabled={busy} onClick={() => update({ status: 'open' })}>
            {status === 'unknown' ? 'Auf die Versandliste setzen' : 'Rückgängig'}
          </Button>
        )}
      </div>
      {status === 'shipped' && <EbayShipmentPanel item={item} />}
    </Card>
  );
}
