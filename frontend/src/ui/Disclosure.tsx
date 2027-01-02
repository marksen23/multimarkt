import type { ReactNode } from 'react';
import { Icon } from './Icon';

/** Aufklappbare Karte: links der Name, rechts der Kurzstand, damit zugeklappt nichts Wichtiges fehlt. */
export function Disclosure({
  title,
  summary,
  children,
  plain = false,
}: {
  title: string;
  summary?: ReactNode;
  children: ReactNode;
  /** Ohne eigene Karte, für Details innerhalb einer Karte. */
  plain?: boolean;
}) {
  return (
    <details className={`group ${plain ? 'rounded-control border border-line' : 'rounded-card border border-line bg-surface shadow-card'}`}>
      <summary
        className={`cursor-pointer list-none flex items-center justify-between gap-3 min-h-11 outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden ${
          plain ? 'px-3 rounded-control' : 'px-4 py-3 rounded-card'
        }`}
      >
        <span className={plain ? 'text-label text-ink-muted' : 'shrink-0 text-body font-semibold text-ink'}>{title}</span>
        <span className="min-w-0 flex items-center gap-2">
          {summary && <span className="min-w-0 truncate text-label font-normal text-ink-faint">{summary}</span>}
          <Icon name="chevronDown" size={16} className="shrink-0 text-ink-faint group-open:rotate-180" />
        </span>
      </summary>
      <div className={plain ? 'px-3 pb-3 space-y-3' : 'px-4 pb-4 space-y-3'}>{children}</div>
    </details>
  );
}
