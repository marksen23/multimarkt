import { describe, expect, it } from 'vitest';
import { batchSessionLabel, nextReviewId } from './batch-session';

describe('batchSessionLabel', () => {
  it('counts captured items in German', () => {
    expect(batchSessionLabel(1)).toBe('1 Artikel in dieser Serie erfasst');
    expect(batchSessionLabel(3)).toBe('3 Artikel in dieser Serie erfasst');
  });
});

describe('nextReviewId', () => {
  it('walks the review queue and stops at the end', () => {
    expect(nextReviewId(['a', 'b', 'c'], 'a')).toBe('b');
    expect(nextReviewId(['a', 'b', 'c'], 'c')).toBeNull();
    expect(nextReviewId(['a', 'b'], 'missing')).toBe('a');
  });
});
