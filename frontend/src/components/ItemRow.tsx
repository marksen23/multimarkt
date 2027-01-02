import { Link } from 'react-router-dom';
import type { ItemListEntry } from '../api/types';
import { ChannelMarks } from './ChannelMarks';
import { Icon, PhaseBadge, PHASE_BORDER, Spinner, statusInfo } from '../ui';
import { reservationOf } from '../lib/reservation';
import { formatEuro, relativeDate } from '../lib/format';

/** Spalten der Bestandstabelle ab 1024 px: Foto, Artikel, Status, Preis, Lagerort, Kanäle, Pfeil. */
const TABLE_GRID =
  'lg:grid lg:grid-cols-[2.5rem_minmax(0,1fr)_7rem_4.75rem_6.25rem_8.5rem_1.5rem] xl:grid-cols-[2.5rem_minmax(0,1fr)_7.5rem_5rem_9rem_11rem_1.5rem] lg:gap-x-3 lg:px-3';

/** Spaltenköpfe zu den Zeilen mit `table`. Vorlesen ist unnötig, jede Zeile nennt ihre Werte selbst. */
export function ItemTableHead() {
  return (
    <div
      aria-hidden="true"
      className={`hidden ${TABLE_GRID} py-2 border-b border-line text-micro uppercase text-ink-faint`}
    >
      <span className="col-start-2">Artikel</span>
      <span>Status</span>
      <span className="text-right">Preis</span>
      <span>Lagerort</span>
      <span>Kanäle</span>
    </div>
  );
}

export function ItemRow({
  entry: { item, listings, thumbnailUrl, soldPrice },
  action,
  meta,
  selection,
  table = false,
}: {
  entry: ItemListEntry;
  /** Nächster Schritt als Aufforderung rechts (z. B. „Prüfen“). */
  action?: string;
  meta?: string;
  /** Im Auswahlmodus wählt ein Tipp aus, statt den Artikel zu öffnen. */
  selection?: { selected: boolean; onToggle: () => void };
  /** Ab 1024 px eine Tabellenzeile statt einer Karte. */
  table?: boolean;
}) {
  const { phase } = statusInfo(item.status);
  const price = soldPrice ?? listings[0]?.sellingPrice;
  const rowClass = `tw-press tw-flat tw-wide group flex items-center gap-3 bg-surface border rounded-card shadow-card p-3 hover:border-accent/40 outline-none [--tw-hover-fill:transparent] focus-visible:ring-2 focus-visible:ring-accent ${PHASE_BORDER[phase]} ${
    table
      ? `${TABLE_GRID} lg:py-2 lg:rounded-none lg:shadow-none lg:border-0 lg:border-b lg:border-line lg:hover:bg-surface-hover lg:focus-visible:ring-inset`
      : ''
  }`;
  const thumbClass = `w-14 h-14 rounded-control border border-line shrink-0 ${table ? 'lg:w-10 lg:h-10' : ''}`;
  const content = (
    <>
      {thumbnailUrl ? (
        <img src={thumbnailUrl} alt="" className={`${thumbClass} object-cover`} />
      ) : (
        <span className={`${thumbClass} bg-surface-hover flex items-center justify-center text-ink-faint`}>
          <Icon name="camera" size={20} />
        </span>
      )}
      <div className={`min-w-0 flex-1 ${table ? 'lg:contents' : ''}`}>
        <div className="min-w-0">
          <p
            className={`text-body font-semibold text-ink truncate ${table ? 'lg:whitespace-normal lg:line-clamp-2 lg:leading-snug' : ''}`}
          >
            {item.title ?? 'Unbenannter Artikel'}
          </p>
          <p className="text-label font-normal text-ink-faint truncate">
            {meta ?? item.condition ?? 'Zustand offen'} · {relativeDate(item.updatedAt)}
          </p>
        </div>
        <div className={`mt-1.5 flex items-center gap-2 ${table ? 'lg:contents' : ''}`}>
          <PhaseBadge status={item.status} className={table ? 'lg:col-start-3 lg:justify-self-start' : undefined} />
          {price != null && (
            <span
              className={`text-label tabular-nums text-ink-muted ${table ? 'lg:col-start-4 lg:text-right lg:text-ink' : ''}`}
            >
              {formatEuro(price)}
            </span>
          )}
          <span className={`contents ${table ? 'lg:flex lg:flex-col lg:min-w-0 lg:col-start-5' : ''}`}>
            {reservationOf(item) && <span className="shrink-0 text-label text-accent">Reserviert</span>}
            {item.storageLocation && (
              <span className="min-w-0 truncate text-label font-normal text-ink-muted">{item.storageLocation}</span>
            )}
          </span>
        </div>
        <ChannelMarks listings={listings} className={table ? 'lg:mt-0 lg:col-start-6' : undefined} />
      </div>
      <span className={`contents ${table ? 'lg:flex lg:col-start-7 lg:justify-end' : ''}`}>
        {selection ? (
          <span
            className={`shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center ${
              selection.selected ? 'bg-accent border-accent text-accent-ink' : 'border-ink-faint'
            }`}
          >
            {selection.selected && <Icon name="check" size={14} strokeWidth={3} />}
          </span>
        ) : action ? (
          <span className="shrink-0 inline-flex items-center gap-1 h-8 px-3 rounded-full bg-accent-soft text-accent text-label">
            {action}
            <Icon name="chevronRight" size={14} strokeWidth={2.4} />
          </span>
        ) : item.status === 'ANALYZING' ? (
          <Spinner className="shrink-0" />
        ) : (
          <Icon name="chevronRight" className="text-ink-faint group-hover:text-accent" />
        )}
      </span>
    </>
  );
  if (selection) {
    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={selection.selected}
        aria-label={item.title ?? 'Unbenannter Artikel'}
        onClick={selection.onToggle}
        className={`${rowClass} w-full text-left`}
      >
        {content}
      </button>
    );
  }
  return (
    <Link to={`/items/${item.id}`} className={rowClass}>
      {content}
    </Link>
  );
}
