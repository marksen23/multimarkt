import type { CSSProperties } from 'react';
import type { ItemAttribute } from '../../api/types';
import { Icon, Notice } from '../../ui';

export function ReviewHeader({
  isOneTap,
  missingCount,
  inferredCount,
  autoConfirmedCount,
  attributes,
  reanalyzeError,
  totalQuestions,
  answeredQuestions,
}: {
  isOneTap: boolean;
  missingCount: number;
  inferredCount: number;
  autoConfirmedCount: number;
  attributes: ItemAttribute[];
  reanalyzeError: string | null;
  totalQuestions: number;
  answeredQuestions: number;
}) {
  const needed = missingCount + inferredCount + 1;
  return (
    <header className="bg-surface/90 backdrop-blur p-4 border-b border-line sticky top-0 z-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-title text-ink">{isOneTap ? 'Fast fertig!' : 'Kurze Fragen'}</h1>
          <p aria-live="polite" className="text-label font-normal text-ink-muted mt-0.5">
            {isOneTap
              ? 'KI hat alles erkannt — nur Zustand bestätigen'
              : `${needed} Angabe${needed !== 1 ? 'n' : ''} nötig`}
          </p>
        </div>
        {autoConfirmedCount > 0 && (
          <span className="inline-flex items-center gap-1 text-label bg-accent-soft text-accent px-2 py-1 rounded-full">
            {autoConfirmedCount} erkannt <Icon name="check" size={12} strokeWidth={3} />
          </span>
        )}
      </div>
      {attributes.some((attribute) => attribute.source.startsWith('mock-gemini')) && (
        <Notice tone="warning">
          Die Fotos wurden nicht gelesen. Ohne GEMINI_API_KEY bleibt die Erkennung leer — Kategorie und Merkmale
          trägst du hier selbst ein.
        </Notice>
      )}
      {attributes.some((attribute) => attribute.source.endsWith(':auto')) && (
        <Notice tone="warning">
          Einige Angaben wurden früher ohne deine Prüfung als bestätigt gespeichert. „KI-Analyse wiederholen“ setzt
          sie zurück.
        </Notice>
      )}
      {reanalyzeError && <Notice tone="danger">{reanalyzeError}</Notice>}
      <div
        role="progressbar"
        aria-valuenow={totalQuestions > 0 ? Math.round((answeredQuestions / totalQuestions) * 100) : 0}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Fortschritt"
        className="tw-progress mt-3 h-1.5 bg-line rounded-full"
        style={{ '--tw-progress': totalQuestions > 0 ? answeredQuestions / totalQuestions : 0 } as CSSProperties}
      >
        <div className="h-full bg-accent rounded-full" />
      </div>
    </header>
  );
}
