import { describe, expect, it } from 'vitest';
import app from '../App.tsx?raw';
import { pageTitle } from './page-title';

describe('pageTitle', () => {
  it('kennt jede Route aus App.tsx und vergibt keinen Titel doppelt', () => {
    const routes = [...app.matchAll(/<Route path="(\/[^"]*)"/g)].map((match) => match[1]!.replace(':id', 'abc'));
    expect(routes.length).toBeGreaterThan(15);
    const titles = routes.map(pageTitle);
    expect(titles).not.toContain('Seite nicht gefunden · Resale OS');
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('benennt unbekannte Adressen', () => {
    expect(pageTitle('/gibt-es-nicht')).toBe('Seite nicht gefunden · Resale OS');
  });
});
