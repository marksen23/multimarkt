import { useState } from 'react';
import { ApiRequestError } from '../api/client';
import { salesApi, type SaleRecord } from '../api/sales';
import { formatEur } from '../margin/sale-closeout';
import { Button, inputClass } from '../ui';

function parseAmount(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (normalized === '' || normalized === '.') return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100) / 100;
}

function todayIso(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function sourceWord(source: 'estimated' | 'actual' | null | undefined): string {
  return source === 'actual' ? 'echt' : 'geschätzt';
}

/**
 * Echte Gebühr, echte Versandkosten und Retoure zu einem erfassten Verkauf.
 * Speichern der Beträge markiert sie als echt.
 */
export function SaleAdjustments({
  saleId,
  proceedsEur,
  feeEur,
  shippingEur,
  feeSource,
  shippingSource,
  buyerShippingEur,
  refundedAmountEur,
  fullyRefunded,
  restocked,
  countsForDac7,
  busy,
  onChanged,
}: {
  saleId: string;
  proceedsEur: number;
  feeEur: number;
  shippingEur: number;
  feeSource: 'estimated' | 'actual' | null;
  shippingSource: 'estimated' | 'actual' | null;
  buyerShippingEur: number | null;
  refundedAmountEur: number;
  fullyRefunded: boolean;
  restocked: boolean;
  countsForDac7: boolean;
  busy?: boolean;
  onChanged: (record: SaleRecord) => void;
}) {
  const [fee, setFee] = useState(String(feeEur));
  const [shipping, setShipping] = useState(String(shippingEur));
  const [kind, setKind] = useState<'partial' | 'full'>('partial');
  const remaining = Math.max(0, Math.round((proceedsEur - refundedAmountEur) * 100) / 100);
  const [amount, setAmount] = useState(remaining > 0 ? String(remaining) : '');
  const [feeRefund, setFeeRefund] = useState('');
  const [refundedOn, setRefundedOn] = useState(todayIso());
  const [note, setNote] = useState('');
  const [restock, setRestock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<'costs' | 'refund' | null>(null);

  const saveCosts = async () => {
    const nextFee = parseAmount(fee);
    const nextShipping = parseAmount(shipping);
    if (nextFee == null || nextShipping == null) {
      setError('Gebühr und Versand brauchen einen Betrag, 0 € ist erlaubt.');
      return;
    }
    setPending('costs');
    setError(null);
    try {
      const record = await salesApi.updateCosts(saleId, { feeEur: nextFee, shippingEur: nextShipping });
      onChanged(record);
    } catch (caught) {
      setError(caught instanceof ApiRequestError ? caught.body.message : 'Die Beträge konnten nicht gespeichert werden.');
    } finally {
      setPending(null);
    }
  };

  const saveRefund = async () => {
    const nextAmount = kind === 'full' ? remaining : parseAmount(amount);
    if (nextAmount == null || nextAmount <= 0) {
      setError('Der Erstattungsbetrag muss größer als 0 € sein.');
      return;
    }
    const nextFee = feeRefund.trim() === '' ? null : parseAmount(feeRefund);
    if (feeRefund.trim() !== '' && nextFee == null) {
      setError('Die erstattete Gebühr ist kein Betrag.');
      return;
    }
    setPending('refund');
    setError(null);
    try {
      const record = await salesApi.refund(saleId, {
        kind,
        amountEur: nextAmount,
        feeRefundEur: nextFee,
        refundedOn,
        note: note.trim() || null,
        restock: kind === 'full' && restock,
      });
      onChanged(record);
    } catch (caught) {
      setError(caught instanceof ApiRequestError ? caught.body.message : 'Die Erstattung konnte nicht gespeichert werden.');
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-micro text-ink-faint">
        Gebühr {sourceWord(feeSource)} · Versand {sourceWord(shippingSource)}
        {buyerShippingEur != null ? ` · Käufer zahlte ${formatEur(buyerShippingEur)} Versand` : ''}
      </p>
      {fullyRefunded && (
        <p className="text-label font-normal text-ink-muted">
          Volle Retoure. {countsForDac7 ? '' : 'Der Verkauf zählt nicht mehr im Plattform-Zähler, der Erlös auch nicht.'}
          {restocked ? ' Der Artikel ist zurück im Lager.' : ''}
        </p>
      )}
      {!fullyRefunded && refundedAmountEur > 0 && (
        <p className="text-label font-normal text-ink-muted">
          Teilerstattung {formatEur(refundedAmountEur)}. Der Verkauf bleibt im Plattform-Zähler, der Erlös ist niedriger.
        </p>
      )}
      <details className="rounded-control border border-line">
        <summary className="cursor-pointer list-none flex items-center min-h-11 px-3 py-2 text-label text-ink-muted outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
          Echte Gebühr und Versand
        </summary>
        <div className="px-3 pb-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="block text-micro uppercase text-ink-faint">Gebühr € · echt</span>
              <input value={fee} inputMode="decimal" onChange={(event) => setFee(event.target.value)} className={inputClass} />
            </label>
            <label className="space-y-1">
              <span className="block text-micro uppercase text-ink-faint">Versand € · echt</span>
              <input
                value={shipping}
                inputMode="decimal"
                onChange={(event) => setShipping(event.target.value)}
                className={inputClass}
              />
            </label>
          </div>
          <Button variant="soft" size="sm" loading={pending === 'costs'} disabled={busy || pending != null} onClick={() => void saveCosts()}>
            Beträge speichern
          </Button>
        </div>
      </details>
      {!fullyRefunded && remaining > 0 && (
        <details className="rounded-control border border-line">
          <summary className="cursor-pointer list-none flex items-center min-h-11 px-3 py-2 text-label text-ink-muted outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
            Retoure oder Erstattung
          </summary>
          <div className="px-3 pb-3 space-y-2">
            <p className="text-micro text-ink-faint">
              Eine volle Retoure nimmt den Verkauf aus Anzahl und Erlös des Plattform-Zählers. Eine Teilerstattung senkt nur
              den Erlös. Eine zurückgezahlte Gebühr mindert die Kosten.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="block text-micro uppercase text-ink-faint">Art</span>
                <select
                  value={kind}
                  onChange={(event) => {
                    const next = event.target.value === 'full' ? 'full' : 'partial';
                    setKind(next);
                    if (next === 'full') setAmount(String(remaining));
                    if (next !== 'full') setRestock(false);
                  }}
                  className={inputClass}
                >
                  <option value="partial">Teilerstattung</option>
                  <option value="full">Volle Retoure</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block text-micro uppercase text-ink-faint">Datum</span>
                <input type="date" value={refundedOn} onChange={(event) => setRefundedOn(event.target.value)} className={inputClass} />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="block text-micro uppercase text-ink-faint">Betrag €</span>
                <input
                  value={kind === 'full' ? String(remaining) : amount}
                  inputMode="decimal"
                  readOnly={kind === 'full'}
                  onChange={(event) => setAmount(event.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="space-y-1">
                <span className="block text-micro uppercase text-ink-faint">Gebühr zurück €</span>
                <input
                  value={feeRefund}
                  inputMode="decimal"
                  placeholder="optional"
                  onChange={(event) => setFeeRefund(event.target.value)}
                  className={inputClass}
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="block text-micro uppercase text-ink-faint">Notiz</span>
              <input value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} className={inputClass} />
            </label>
            {kind === 'full' && (
              <label className="flex items-center gap-2 min-h-11 text-label font-normal text-ink">
                <input
                  type="checkbox"
                  checked={restock}
                  onChange={(event) => setRestock(event.target.checked)}
                  className="mt-1"
                />
                <span>Artikel zurück ins Lager. Der Verkauf bleibt in der Liste, der Status wird wieder bereit.</span>
              </label>
            )}
            <Button variant="soft" size="sm" loading={pending === 'refund'} disabled={busy || pending != null} onClick={() => void saveRefund()}>
              Erstattung speichern
            </Button>
          </div>
        </details>
      )}
      {error && <p className="text-label font-normal text-danger">{error}</p>}
    </div>
  );
}
