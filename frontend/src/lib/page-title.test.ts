import { describe, expect, it } from 'vitest';
import { pageTitle } from './page-title';

describe('pageTitle', () => {
  it('stellt den Seitennamen vor den App-Namen', () => {
    expect(pageTitle('Bestand')).toBe('Bestand · Resale OS');
  });

  it('fällt ohne Seitennamen auf den App-Namen zurück', () => {
    expect(pageTitle(null)).toBe('Resale OS');
    expect(pageTitle('  ')).toBe('Resale OS');
  });
});
