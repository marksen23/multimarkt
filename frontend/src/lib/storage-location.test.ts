import { describe, expect, it } from 'vitest';
import type { ItemListEntry } from '../api/types';
import { matchesSearch } from './storage-location';

const entry = (storageLocation: string | null) =>
  ({
    item: { title: 'Bohrmaschine', condition: 'Gut', storageLocation },
    listings: [],
  }) as unknown as ItemListEntry;

describe('matchesSearch', () => {
  it('finds an item by its storage location', () => {
    expect(matchesSearch(entry('Regal 2, Kiste B'), ' kiste b ')).toBe(true);
    expect(matchesSearch(entry('Regal 2, Kiste B'), 'kiste c')).toBe(false);
  });

  it('still finds title and condition when no location is set', () => {
    expect(matchesSearch(entry(null), 'bohr')).toBe(true);
    expect(matchesSearch(entry(null), 'gut')).toBe(true);
    expect(matchesSearch(entry(null), 'null')).toBe(false);
    expect(matchesSearch(entry(null), '')).toBe(true);
  });
});
