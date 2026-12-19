import type { ReviewQueueKind } from '../api/types';

export function reviewKindLabel(kind: ReviewQueueKind): string {
  switch (kind) {
    case 'failed':
      return 'Fehler';
    case 'running':
      return 'läuft';
    case 'review':
      return 'Zustand prüfen';
    case 'listing':
      return 'Preis und Inserat';
  }
}

export function reviewAction(kind: ReviewQueueKind): string {
  switch (kind) {
    case 'failed':
      return 'Erneut';
    case 'running':
      return 'Ansehen';
    case 'review':
      return 'Prüfen';
    case 'listing':
      return 'Inserieren';
  }
}
