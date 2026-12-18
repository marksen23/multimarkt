/**
 * Verteilung einer Bestell-Gebühr oder eines Bestell-Versands auf Positionen.
 * Reine Rechnung, keine eBay-Aufrufe.
 *
 * Eine Positions-Angabe gewinnt. Fehlt sie, wird der Bestellbetrag nach dem
 * Positionswert verteilt. Die letzte offene Position bekommt die restlichen
 * Cent, damit die Summe exakt aufgeht. Beträge unter null bleiben leer.
 */

export interface MarketplaceAmountLine {
  /** Betrag, der schon an dieser Position steht. Sonst null. */
  own: number | null;
  /** Gewicht, typisch der Warenwert. 0 teilt gleichmäßig, wenn alle Gewichte 0 sind. */
  weight: number;
}

export function allocateMarketplaceAmounts(
  orderAmount: number | null,
  lines: MarketplaceAmountLine[],
): Array<number | null> {
  if (lines.length === 0) return [];
  const own = lines.map((line) => (line.own == null ? null : round2(line.own)));
  if (own.every((value) => value == null)) {
    if (orderAmount == null) return own;
    return splitAmount(round2(orderAmount), lines.map((line) => line.weight));
  }
  if (orderAmount == null) return own;
  let known = 0;
  for (const value of own) known += value ?? 0;
  known = round2(known);
  const remainder = round2(orderAmount - known);
  if (remainder <= 0) return own;
  const missing = own.flatMap((value, index) => (value == null ? [index] : []));
  if (missing.length === 0) return own;
  const shares = splitAmount(
    remainder,
    missing.map((index) => lines[index]?.weight ?? 0),
  );
  const result = [...own];
  missing.forEach((index, shareIndex) => {
    result[index] = shares[shareIndex] ?? 0;
  });
  return result;
}

export function allocateCents(totalCents: number, weights: number[]): number[] {
  const count = weights.length;
  if (count === 0) return [];
  const cents = Math.max(0, Math.round(totalCents));
  const safe = weights.map((weight) => (Number.isFinite(weight) && weight > 0 ? weight : 0));
  const sum = safe.reduce((total, weight) => total + weight, 0);
  let used = 0;
  return safe.map((weight, index) => {
    if (index === count - 1) return cents - used;
    const share = sum === 0 ? Math.floor(cents / count) : Math.floor((cents * weight) / sum);
    used += share;
    return share;
  });
}

function splitAmount(amount: number, weights: number[]): number[] {
  return allocateCents(Math.round(amount * 100), weights).map((cents) => cents / 100);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
