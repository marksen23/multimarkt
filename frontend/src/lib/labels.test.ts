import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import type { ItemListEntry } from '../api/types';
import { itemLabel, labelSheets, locationLabel, onlyThisDevice, sameLocation, usedLocations, type Label } from './labels';
import { qrModules, QUIET_ZONE } from './qr';

const entry = (id: string, storageLocation: string | null, status = 'READY') =>
  ({ item: { id, title: id, storageLocation, status }, listings: [] }) as unknown as ItemListEntry;

/** Liest den Code so, wie es eine Kamera tun würde: als Bild. */
function scan(text: string): string | undefined {
  const scale = 4;
  const modules = qrModules(text);
  const size = (modules.length + 2 * QUIET_ZONE) * scale;
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dark = modules[Math.floor(y / scale) - QUIET_ZONE]?.[Math.floor(x / scale) - QUIET_ZONE];
      if (dark) pixels.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
    }
  }
  return jsQR(pixels, size, size)?.data;
}

describe('labels', () => {
  it('produces codes that scan back to the article and the box', () => {
    const origin = 'http://192.168.1.20:3000';
    const item = itemLabel(entry('00000000-0000-4000-8000-000000000001', 'Regal 2'), origin);
    expect(scan(item.url)).toBe(`${origin}/items/00000000-0000-4000-8000-000000000001`);

    const box = scan(locationLabel('Kiste Ä & Ö, 2+3', origin).url)!;
    expect(new URL(box).pathname).toBe('/bestand');
    expect(new URL(box).searchParams.get('ort')).toBe('Kiste Ä & Ö, 2+3');
  });

  it('lists places of stock that is still there once, in natural order', () => {
    const entries = [
      entry('a', 'Regal 10'),
      entry('b', 'regal 2'),
      entry('c', 'Regal 2 '),
      entry('d', null),
      entry('e', 'Keller', 'SOLD'),
    ];
    expect(usedLocations(entries)).toEqual(['regal 2', 'Regal 10']);
    expect(sameLocation(' Regal 2', 'regal 2')).toBe(true);
    expect(sameLocation('Regal 20', 'Regal 2')).toBe(false);
    expect(sameLocation(null, 'Regal 2')).toBe(false);
  });

  it('skips used places on the first sheet and continues on the next', () => {
    const labels = Array.from({ length: 5 }, (_, i) => ({ key: String(i) }) as Label);
    const sheets = labelSheets(labels, 21);
    expect(sheets.map((sheet) => sheet.length)).toEqual([24, 2]);
    expect(sheets[0].slice(0, 21).every((cell) => cell === null)).toBe(true);
    expect(sheets[1].map((cell) => cell?.key)).toEqual(['3', '4']);
    expect(labelSheets([], 5)).toEqual([]);
  });

  it('knows addresses only this device can open', () => {
    expect(['localhost', '127.0.0.1', '192.168.1.20', 'markt.example'].map(onlyThisDevice)).toEqual([true, true, false, false]);
  });
});
