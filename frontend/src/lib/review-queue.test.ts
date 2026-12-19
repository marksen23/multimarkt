import { describe, expect, it } from 'vitest';
import { reviewAction, reviewKindLabel } from './review-queue';

describe('review queue labels', () => {
  it('uses the German status words from the capture session', () => {
    expect(reviewKindLabel('running')).toBe('läuft');
    expect(reviewKindLabel('failed')).toBe('Fehler');
    expect(reviewAction('review')).toBe('Prüfen');
    expect(reviewAction('listing')).toBe('Inserieren');
  });
});
