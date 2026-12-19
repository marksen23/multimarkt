import { Link } from 'react-router-dom';
import { Icon } from '../../ui';

/** Meldet den Verkauf über das Online-Listing (mit echtem Preis); ohne verfolgtes Portal nur den Status. */
export function NegotiationEntry({ itemId }: { itemId: string }) {
  return (
    <Link
      to={`/items/${itemId}/verhandlung`}
      aria-label="Verhandlung — Käufernachricht einfügen und Antworten kopieren"
      className="flex items-center gap-3 bg-surface border border-line rounded-card p-4 hover:bg-surface-hover"
    >
      <div className="flex-1 min-w-0">
        <span className="text-micro uppercase text-ink-muted">Verhandlung</span>
        <p className="text-body text-ink mt-1">
          Käufernachricht einfügen. Drei Antworten zum Kopieren, nichts wird gesendet.
        </p>
      </div>
      <Icon name="chevronRight" className="shrink-0 text-ink-faint" size={18} />
    </Link>
  );
}
