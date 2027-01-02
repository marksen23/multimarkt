import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { salesApi, type SaleRecord } from '../api/sales';
import type { Item } from '../api/types';
import { computeSaleCloseout, formatEur, type SaleCloseoutDraft } from '../margin/sale-closeout';
import { Card, Icon } from '../ui';
import { SaleAdjustments } from './SaleAdjustments';
import { SaleCloseoutForm } from './SaleCloseoutForm';

function formatSoldAt(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function SaleResultPanel({
  item,
  busy,
  onRecord,
  onChanged,
}: {
  item: Item;
  busy: boolean;
  onRecord: (draft: SaleCloseoutDraft) => Promise<void>;
  onChanged?: () => void;
}) {
  const [record, setRecord] = useState<SaleRecord | null>(null);
  useEffect(() => {
    if (item.saleProceedsEur == null) return;
    let active = true;
    salesApi
      .forItem(item.id)
      .then((next) => {
        if (active) setRecord(next);
      })
      .catch(() => {
        if (active) setRecord(null);
      });
    return () => {
      active = false;
    };
  }, [item.id, item.saleProceedsEur, item.saleFeeEur, item.saleShippingEur, item.updatedAt]);

  if (item.saleProceedsEur == null) {
    return (
      <Card className="p-4 space-y-3">
        <div>
          <p className="text-micro uppercase text-ink-faint">Verkaufsabschluss</p>
          <p className="text-label font-normal text-ink-faint mt-1">
            Der Artikel ist verkauft. Erlös, Portal, Gebühren und Versand fehlen noch.
          </p>
        </div>
        <SaleCloseoutForm
          initialProceeds={null}
          initialPortal="Kleinanzeigen"
          purchasePriceEur={item.purchasePriceEur}
          showProfit
          busy={busy}
          submitLabel="Abschluss speichern"
          onSubmit={(draft) => void onRecord(draft)}
        />
      </Card>
    );
  }

  const result = computeSaleCloseout({
    proceedsEur: item.saleProceedsEur,
    feeEur: record?.feeEur ?? item.saleFeeEur ?? 0,
    shippingEur: record?.shippingEur ?? item.saleShippingEur ?? 0,
    purchasePriceEur: item.salePurchasePriceEur,
  });
  const profit = record?.netProfitEur ?? result.netProfitEur;
  const netEur =
    record && record.refundedAmountEur > 0
      ? Math.round(
          ((record.fullyRefunded ? 0 : Math.max(0, record.proceedsEur - record.refundedAmountEur)) -
            Math.max(0, record.feeEur - record.feeRefundEur) -
            record.shippingEur) *
            100,
        ) / 100
      : result.netEur;
  const feeLabel = (record?.feeSource ?? item.saleFeeSource) === 'actual' ? 'echt' : 'geschätzt';
  const shippingLabel = (record?.shippingSource ?? item.saleShippingSource) === 'actual' ? 'echt' : 'geschätzt';

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-micro uppercase text-ink-faint">Verkaufsabschluss</p>
        <p className="text-label font-normal text-ink-faint">{formatSoldAt(item.soldAt)}</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-body">
        <Figure label="Erlös" value={formatEur(item.saleProceedsEur)} />
        <Figure label="Portal" value={item.salePortal ?? '—'} />
        <Figure label={`Gebühren · ${feeLabel}`} value={formatEur(record?.feeEur ?? item.saleFeeEur)} />
        <Figure label={`Versand · ${shippingLabel}`} value={formatEur(record?.shippingEur ?? item.saleShippingEur)} />
        <Figure label="Zahlungsweg" value={item.salePaymentMethod ?? '—'} />
        <Figure label="Käufer" value={item.saleBuyer ?? '—'} />
        <Figure label="Einstand" value={formatEur(item.salePurchasePriceEur)} />
        <Figure label="Netto" value={formatEur(netEur)} />
        <Figure
          label="Nettogewinn"
          value={profit == null ? '—' : formatEur(profit)}
          emphasis
          negative={profit != null && profit < 0}
        />
      </dl>
      {item.saleNotes && <p className="text-label font-normal text-ink-muted">{item.saleNotes}</p>}
      {(record?.buyerShippingEur ?? item.saleBuyerShippingEur) != null && (
        <p className="text-label font-normal text-ink-muted">
          Der Käufer hat {formatEur(record?.buyerShippingEur ?? item.saleBuyerShippingEur)} Versand gezahlt.
        </p>
      )}
      {record != null && record.refundedAmountEur > 0 && (
        <p className="text-label font-normal text-ink-muted">
          Erstattung {formatEur(record.refundedAmountEur)}
          {record.refundedOn ? ` am ${record.refundedOn.split('-').reverse().join('.')}` : ''}
          {record.feeRefundEur > 0 ? ` · Gebühr zurück ${formatEur(record.feeRefundEur)}` : ''}
          {record.fullyRefunded ? ' · volle Retoure' : ' · teilweise'}
        </p>
      )}
      {profit == null && (
        <p className="text-label font-normal text-ink-muted">Einkaufspreis fehlt — der Gewinn ist nicht gerechnet.</p>
      )}
      <p className="text-label font-normal text-ink-faint">
        Gewinn = Erlös − Gebühren − Versand − Einkauf. Eine Erstattung zieht den Betrag ab, eine zurückgezahlte Gebühr zählt
        wieder dazu. Bei voller Retoure ins Lager fällt der Einkauf aus diesem Verkauf.
      </p>
      {record && (
        <SaleAdjustments
          saleId={record.saleId}
          proceedsEur={record.proceedsEur}
          feeEur={record.feeEur}
          shippingEur={record.shippingEur}
          feeSource={record.feeSource}
          shippingSource={record.shippingSource}
          buyerShippingEur={record.buyerShippingEur}
          refundedAmountEur={record.refundedAmountEur}
          fullyRefunded={record.fullyRefunded}
          restocked={record.restocked}
          countsForDac7={record.countsForDac7}
          busy={busy}
          onChanged={(next) => {
            setRecord(next);
            onChanged?.();
          }}
        />
      )}
      <Link to="/verkaeufe" className="tw-tap inline-flex items-center gap-1 text-label text-accent hover:text-accent-hover">
        Zu Verkäufe & Gewinn
        <Icon name="chevronRight" size={14} />
      </Link>
    </Card>
  );
}

function Figure({
  label,
  value,
  emphasis,
  negative,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  negative?: boolean;
}) {
  return (
    <div>
      <dt className="text-micro uppercase text-ink-faint">{label}</dt>
      <dd className={emphasis ? `font-bold ${negative ? 'text-danger' : 'text-ink'}` : 'text-ink'}>{value}</dd>
    </div>
  );
}
