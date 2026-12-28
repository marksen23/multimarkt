import { describe, expect, it } from 'vitest';
import type { PriceDropPreview } from '../api/markdown';
import { droppable, dropSummary, parsePercent } from './price-drop';

describe('parsePercent', () => {
  it('reads whole and decimal percentages', () => {
    expect(parsePercent('10')).toBe(10);
    expect(parsePercent(' 7,5 ')).toBe(7.5);
    expect(parsePercent('90')).toBe(90);
  });
  it.each(['', '0', '0,5', '91', '100', '-5', '10 %', 'zehn'])('rejects %j', (raw) => {
    expect(parsePercent(raw)).toBeNull();
  });
});

describe('price drop', () => {
  const row: PriceDropPreview = {
    itemId: 'a',
    title: null,
    currentPrice: 40,
    nextPrice: 36,
    reachedFloor: false,
    manualPortals: [],
    reason: null,
  };
  it('leaves out articles without a new price', () => {
    expect(droppable([row, { ...row, itemId: 'b', nextPrice: null, reason: 'Nicht online.' }])).toEqual([row]);
  });
  it('sums up what happened', () => {
    const result = (status: 'lowered' | 'task' | 'failed') => ({ status, message: '' });
    expect(dropSummary([result('lowered'), result('task'), result('lowered')])).toBe('2 gesenkt, 1 als Aufgabe auf Heute');
    expect(dropSummary([result('failed')])).toBe('1 fehlgeschlagen');
  });
});
