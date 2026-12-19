import { ItemLifecycleState } from '../state-vocabulary';

export const ANALYSIS_STATUSES = ['queued', 'running', 'ready', 'failed'] as const;
export type AnalysisStatus = (typeof ANALYSIS_STATUSES)[number];

export const REVIEW_QUEUE_KINDS = ['failed', 'running', 'review', 'listing'] as const;
export type ReviewQueueKind = (typeof REVIEW_QUEUE_KINDS)[number];

export function isAnalysisStatus(value: string | null | undefined): value is AnalysisStatus {
  return !!value && (ANALYSIS_STATUSES as readonly string[]).includes(value);
}

/**
 * „Zu prüfen“: fehlgeschlagene Analysen zuerst, dann laufende, dann
 * Zustandsprüfung, dann Preis/Inserat. Andere Status gehören nicht hierher.
 */
export function classifyReviewItem(item: {
  status: ItemLifecycleState;
  analysisStatus?: string | null;
}): ReviewQueueKind | null {
  if (item.analysisStatus === 'failed' && (item.status === 'ANALYZING' || item.status === 'NEW')) {
    return 'failed';
  }
  if (item.status === 'ANALYZING' || item.analysisStatus === 'queued' || item.analysisStatus === 'running') {
    if (item.status === 'ANALYZING') return 'running';
  }
  if (item.status === 'REVIEW_REQUIRED') return 'review';
  if (item.status === 'READY') return 'listing';
  return null;
}

export function reviewQueueRank(kind: ReviewQueueKind): number {
  return REVIEW_QUEUE_KINDS.indexOf(kind);
}

export function analysisStatusLabel(status: AnalysisStatus | null | undefined, itemStatus: ItemLifecycleState): string {
  if (status === 'failed') return 'Fehler';
  if (status === 'ready' || itemStatus === 'REVIEW_REQUIRED' || itemStatus === 'READY') return 'bereit';
  if (status === 'queued' || status === 'running' || itemStatus === 'ANALYZING') return 'läuft';
  return 'läuft';
}
