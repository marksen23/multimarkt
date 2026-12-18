/**
 * Gewinn und DAC7 nach echten Gebühren, Versand und Erstattungen.
 * Reine Rechnung, keine DB.
 *
 * Gewinn ohne Erstattung bleibt der gespeicherte Abschluss
 * (Erlös − Gebühren − Versand − Einkauf).
 *
 * Eine Erstattung zieht den erstatteten Betrag vom Erlös ab. Eine
 * zurückgezahlte Marktplatzgebühr mindert die Gebühr, nicht den Erlös.
 * Netto-Erstattung für den Gewinn ist also Erstattungsbetrag minus
 * erstattete Gebühr.
 *
 * Volle Retoure: der Verkauf fällt aus dem DAC7-Zähler und aus dem
 * DAC7-Erlös der Plattform. Der Monats- und Kanalerlös wird 0.
 * Teilerstattung: der Zähler bleibt, der Erlös sinkt um den Betrag.
 *
 * Volle Retoure mit Rückgabe ins Lager: der Einkauf zählt in diesem
 * Verkauf nicht mehr, weil der Artikel wieder im Bestand ist. Versand
 * und nicht erstattete Gebühren bleiben Kosten.
 */

import { roundMoney } from '../pricing/expected-margin';

export type MoneySource = 'estimated' | 'actual';
export type RefundKind = 'full' | 'partial';

export interface SaleRefundInput {
  kind: RefundKind;
  amountEur: number;
  feeRefundEur: number | null;
  refundedOn: string | null;
  note?: string | null;
}

export interface SaleMoneyInput {
  proceedsEur: number | null;
  feeEur: number | null;
  shippingEur: number | null;
  purchasePriceEur: number | null;
  netProfitEur: number | null;
  restocked?: boolean;
  refunds?: SaleRefundInput[];
}

export interface AdjustedSale {
  fullyRefunded: boolean;
  partiallyRefunded: boolean;
  refundedAmountEur: number;
  feeRefundEur: number;
  refundedOn: string | null;
  netProceedsEur: number | null;
  netFeeEur: number;
  netProfitEur: number | null;
  /** Einkauf bleibt in den Summen. Bei voller Retoure ins Lager nicht. */
  purchaseCounts: boolean;
  /** Volle Retoure zählt nicht. Teilerstattung zählt. */
  countsForDac7: boolean;
  /** Erlös für den DAC7-Zähler. Bei voller Retoure 0, die Zeile zählt dort nicht. */
  dac7ProceedsEur: number;
}

export function adjustSaleMoney(input: SaleMoneyInput): AdjustedSale {
  const refunds = input.refunds ?? [];
  const fullyRefunded = refunds.some((refund) => refund.kind === 'full');
  const partiallyRefunded = !fullyRefunded && refunds.length > 0;
  const refundedAmountEur = roundMoney(refunds.reduce((sum, refund) => sum + refund.amountEur, 0));
  const feeRefundEur = roundMoney(
    refunds.reduce((sum, refund) => sum + (refund.feeRefundEur ?? 0), 0),
  );
  const refundedOn = latestRefundDate(refunds);
  const restocked = input.restocked === true && fullyRefunded;
  const feeEur = roundMoney(input.feeEur ?? 0);
  const shippingEur = roundMoney(input.shippingEur ?? 0);
  const netFeeEur = roundMoney(Math.max(0, feeEur - feeRefundEur));

  const netProceedsEur =
    input.proceedsEur == null
      ? null
      : fullyRefunded
        ? 0
        : roundMoney(Math.max(0, input.proceedsEur - refundedAmountEur));

  const purchaseCounts = input.purchasePriceEur != null && !restocked;
  const purchaseComponent = restocked ? 0 : input.purchasePriceEur;

  return {
    fullyRefunded,
    partiallyRefunded,
    refundedAmountEur,
    feeRefundEur,
    refundedOn,
    netProceedsEur,
    netFeeEur,
    netProfitEur: profitEur({
      refunds,
      proceedsEur: input.proceedsEur,
      storedProfitEur: input.netProfitEur,
      netProceedsEur,
      netFeeEur,
      shippingEur,
      purchaseComponent,
    }),
    purchaseCounts,
    countsForDac7: !fullyRefunded,
    dac7ProceedsEur: fullyRefunded ? 0 : roundMoney(netProceedsEur ?? 0),
  };
}

export function sourceLabel(source: MoneySource | null | undefined, amount: number | null): string {
  if (amount == null) return '';
  return source === 'actual' ? 'echt' : 'geschätzt';
}

export function refundKindLabel(input: { fullyRefunded: boolean; partiallyRefunded: boolean }): string {
  if (input.fullyRefunded) return 'voll';
  if (input.partiallyRefunded) return 'teilweise';
  return '';
}

function profitEur(input: {
  refunds: SaleRefundInput[];
  proceedsEur: number | null;
  storedProfitEur: number | null;
  netProceedsEur: number | null;
  netFeeEur: number;
  shippingEur: number;
  purchaseComponent: number | null;
}): number | null {
  if (input.refunds.length === 0) {
    if (input.storedProfitEur != null) return roundMoney(input.storedProfitEur);
    if (input.proceedsEur == null || input.purchaseComponent == null) return null;
    return roundMoney(
      roundMoney(input.proceedsEur) - input.netFeeEur - input.shippingEur - roundMoney(input.purchaseComponent),
    );
  }
  if (input.proceedsEur == null || input.purchaseComponent == null) return null;
  return roundMoney(
    (input.netProceedsEur ?? 0) - input.netFeeEur - input.shippingEur - roundMoney(input.purchaseComponent),
  );
}

function latestRefundDate(refunds: SaleRefundInput[]): string | null {
  let latest: string | null = null;
  for (const refund of refunds) {
    if (!refund.refundedOn) continue;
    if (latest == null || refund.refundedOn > latest) latest = refund.refundedOn;
  }
  return latest;
}
