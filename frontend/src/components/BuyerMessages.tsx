import type { ItemDetail } from '../api/types';
import { buyerMessages } from '../lib/buyer-messages';
import { CopyTextCard } from './CopyTextCard';

/** Fertige Nachrichten zum Kopieren, passend zum Stand des Artikels. */
export function BuyerMessages({ detail: { item, listings } }: { detail: ItemDetail }) {
  const messages = buyerMessages(item, listings);
  if (messages.length === 0) return null;

  return (
    <details className="rounded-card border border-line bg-surface shadow-card">
      <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3 outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-card [&::-webkit-details-marker]:hidden">
        <span className="text-body font-semibold text-ink">Nachrichten an Käufer</span>
        <span className="min-w-0 truncate text-label font-normal text-ink-faint">
          {messages.length === 1 ? messages[0].label : `${messages.length} Texte`}
        </span>
      </summary>
      <div className="px-4 pb-4 space-y-3">
        <p className="text-label font-normal text-ink-muted">
          Zum Einfügen in den Chat beim Portal. Es wird nichts gesendet.
        </p>
        {messages.map(({ id, label, text }) => (
          <CopyTextCard key={`${id}|${text}`} label={label} text={text} noun="Nachricht" />
        ))}
      </div>
    </details>
  );
}
