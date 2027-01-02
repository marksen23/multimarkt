import { describe, expect, it } from 'vitest';
import { entryStateKey, readEntryState } from './entry-state';

const isText = (value: unknown): value is string => typeof value === 'string';

describe('readEntryState', () => {
  it('liefert den gemerkten Wert', () => {
    expect(readEntryState('"live"', isText)).toBe('live');
  });

  it('verwirft Fehlendes, Kaputtes und Werte der falschen Art', () => {
    expect(readEntryState(null, isText)).toBeNull();
    expect(readEntryState('{kaputt', isText)).toBeNull();
    expect(readEntryState('42', isText)).toBeNull();
  });
});

describe('entryStateKey', () => {
  it('trennt Einträge im Verlauf und Namen', () => {
    expect(entryStateKey('abc', 'bestand')).not.toBe(entryStateKey('abd', 'bestand'));
    expect(entryStateKey('abc', 'bestand')).not.toBe(entryStateKey('abc', 'heute'));
  });
});
