import { Link } from 'react-router-dom';
import type { ItemListEntry } from '../api/types';
import { ChannelMarks } from './ChannelMarks';
import { Icon, PhaseBadge, PHASE_BORDER, Spinner, statusInfo } from '../ui';
import { reservationOf } from '../lib/reservation';
import { formatEuro, relativeDate } from '../lib/format';

export function ItemRow({
  entry: { item, listings, thumbnailUrl, soldPrice },
  action,
  meta,
  selection,
}: {
  entry: ItemListEntry;
  /** Nächster Schritt als Aufforderung rechts (z. B. „Prüfen“). */
  action?: string;
  meta?: string;
  /** Im Auswahlmodus wählt ein Tipp aus, statt den Artikel zu öffnen. */
  selection?: { selected: boolean; onToggle: () => void };
}) {
  const { phase } = statusInfo(item.status);
  const price = soldPrice ?? listings[0]?.sellingPrice;
  const rowClass = `tw-press tw-flat tw-wide group flex items-center gap-3 bg-surface border rounded-card shadow-card p-3 hover:border-accent/40 outline-none [--tw-hover-fill:transparent] focus-visible:ring-2 focus-visible:ring-accent ${PHASE_BORDER[phase]}`;
  const content = (
    <>
      {thumbnailUrl ? (
        <img src={thumbnailUrl} alt="" className="w-14 h-14 rounded-control object-cover border border-line shrink-0" />
      ) : (
        <span className="w-14 h-14 rounded-control bg-surface-hover border border-line shrink-0 flex items-center justify-center text-ink-faint">
          <Icon name="camera" size={20} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-body font-semibold text-ink truncate">{item.title ?? 'Unbenannter Artikel'}</p>
        <p className="text-label font-normal text-ink-faint truncate">
          {meta ?? item.condition ?? 'Zustand offen'} · {relativeDate(item.updatedAt)}
        </p>
        <div className="mt-1.5 flex items-center gap-2">
          <PhaseBadge status={item.status} />
          {price != null && <span className="text-label tabular-nums text-ink-muted">{formatEuro(price)}</span>}
          {reservationOf(item) && <span className="shrink-0 text-label text-accent">Reserviert</span>}
          {item.storageLocation && (
            <span className="min-w-0 truncate text-label font-normal text-ink-muted">{item.storageLocation}</span>
          )}
        </div>
        <ChannelMarks listings={listings} />
      </div>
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
