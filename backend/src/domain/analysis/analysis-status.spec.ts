import { analysisStatusLabel, classifyReviewItem } from './analysis-status';

describe('classifyReviewItem', () => {
  it('puts failed analyses first in the review queue', () => {
    expect(classifyReviewItem({ status: 'ANALYZING', analysisStatus: 'failed' })).toBe('failed');
  });

  it('keeps running analyses visible while Gemini works', () => {
    expect(classifyReviewItem({ status: 'ANALYZING', analysisStatus: 'running' })).toBe('running');
    expect(classifyReviewItem({ status: 'ANALYZING', analysisStatus: 'queued' })).toBe('running');
  });

  it('lists condition review and listing separately', () => {
    expect(classifyReviewItem({ status: 'REVIEW_REQUIRED', analysisStatus: 'ready' })).toBe('review');
    expect(classifyReviewItem({ status: 'READY', analysisStatus: 'ready' })).toBe('listing');
  });

  it('ignores sold and listed items', () => {
    expect(classifyReviewItem({ status: 'LISTED', analysisStatus: 'ready' })).toBeNull();
    expect(classifyReviewItem({ status: 'SOLD' })).toBeNull();
  });
});

describe('analysisStatusLabel', () => {
  it('uses the German labels from the capture session', () => {
    expect(analysisStatusLabel('running', 'ANALYZING')).toBe('läuft');
    expect(analysisStatusLabel('ready', 'REVIEW_REQUIRED')).toBe('bereit');
    expect(analysisStatusLabel('failed', 'ANALYZING')).toBe('Fehler');
  });
});
