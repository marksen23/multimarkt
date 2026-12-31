import { Link } from 'react-router-dom';
import type { ItemListEntry } from '../api/types';
import { formatEuro } from '../lib/format';
import { tiedCapital } from '../lib/tied-capital';
import { ButtonLink, Card } from '../ui';

const articles = (count: number) => (count === 1 ? '1 Artikel' : `${count} Artikel`);

/** Einkaufsgeld, das in unverkaufter Ware steckt. */
export function TiedCapitalCard({ entries }: { entries: ItemListEntry[] }) {
  const { totalEur, counted, missing, longest } = tiedCapital(entries);
  if (counted + missing === 0) return null;

  return (
    <Card role="region" aria-label="Gebundenes Geld" className="px-4 py-3 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-micro uppercase text-ink-muted">Gebundenes Geld</span>
        <span className="text-title tabular-nums text-ink">{counted > 0 ? formatEuro(totalEur) : '—'}</span>
      </div>
      <p className="text-label font-normal text-ink-muted">
        {counted > 0 && `${counted === 1 ? '1 unverkaufter Artikel' : `${counted} unverkaufte Artikel`} mit Einkaufspreis. `}
        {missing > 0 &&
          (counted > 0
            ? `${articles(missing)} ohne Einkaufspreis ${missing === 1 ? 'fehlt' : 'fehlen'} in der Summe.`
            : 'Bei keinem unverkauften Artikel steht ein Einkaufspreis.')}
      </p>
      {missing > 0 && (
        <ButtonLink to="/einkaufspreise" variant="secondary" size="sm">
          Einkaufspreise nachtragen
        </ButtonLink>
      )}
      {longest.length > 0 && (
        <div>
          <p className="text-label text-ink">Liegt am längsten</p>
          <ul className="divide-y divide-line">
            {longest.map(({ id, title, priceEur, days }) => (
              <li key={id}>
                <Link to={`/items/${id}`} className="flex items-center gap-3 py-2 min-h-11">
                  <span className="min-w-0 flex-1 truncate text-body text-ink">{title}</span>
                  <span className="shrink-0 text-label font-normal text-ink-muted">
                    {days === 0 ? 'seit heute' : days === 1 ? '1 Tag' : `${days} Tage`}
                  </span>
                  <span className="shrink-0 text-body tabular-nums text-ink">{formatEuro(priceEur)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
