import { describe, expect, it } from 'vitest';
import { mayReload } from './stale-page';

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe('mayReload', () => {
  it('lädt einmal neu, aber nicht in einer Schleife', () => {
    const storage = memory();
    expect(mayReload(storage, 1_000_000)).toBe(true);
    expect(mayReload(storage, 1_005_000)).toBe(false);
  });

  it('lädt beim nächsten Deploy wieder neu', () => {
    const storage = memory();
    mayReload(storage, 1_000_000);
    expect(mayReload(storage, 1_031_000)).toBe(true);
  });

  it('lädt ohne Speicher nicht neu', () => {
    const blocked = {
      getItem: () => null,
      setItem: () => {
        throw new Error('gesperrt');
      },
    };
    expect(mayReload(blocked, 1_000_000)).toBe(false);
  });
});
