import { describe, expect, it } from 'vitest';
import { noticeLine } from './notice-line';

const ok = { count: 0, level: 'ok' as const };

describe('noticeLine', () => {
  it('bleibt weg, wenn nichts fehlt oder der Stand noch unbekannt ist', () => {
    expect(noticeLine(ok, { geminiLive: true, ebayLive: true })).toBeNull();
    expect(noticeLine(ok, null)).toBeNull();
  });

  it('nennt fehlende Schlüssel', () => {
    expect(noticeLine(ok, { geminiLive: false, ebayLive: true })).toEqual({ text: 'Gemini fehlt', tone: 'warning' });
    expect(noticeLine(ok, { geminiLive: false, ebayLive: false })?.text).toBe('Gemini und eBay fehlen');
  });

  it('stellt Betriebsprobleme nach vorn und behält deren Farbe', () => {
    expect(noticeLine({ count: 1, level: 'warn' }, { geminiLive: true, ebayLive: false })).toEqual({
      text: '1 Hinweis im Betrieb · eBay fehlt',
      tone: 'warning',
    });
    expect(noticeLine({ count: 2, level: 'error' }, null)).toEqual({ text: '2 Probleme im Betrieb', tone: 'danger' });
  });
});
