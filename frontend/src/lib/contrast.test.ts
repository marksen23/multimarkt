/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Vitest liefert CSS-Importe leer aus, deshalb direkt von der Platte.
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

/** Farbwerte eines Themes: erster Treffer = hell (@theme), letzter = dunkel. */
function token(name: string, theme: 'light' | 'dark'): string {
  const hits = [...css.matchAll(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`, 'g'))].map((m) => m[1]);
  if (hits.length < 2) throw new Error(`--color-${name} fehlt`);
  return theme === 'light' ? hits[0] : hits[hits.length - 1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('Textfarben auf grauen Flächen', () => {
  for (const theme of ['light', 'dark'] as const) {
    for (const ink of ['ink-faint', 'ink-muted']) {
      for (const surface of ['bg', 'surface', 'surface-hover']) {
        it(`${ink} auf ${surface} (${theme}) erreicht 4,5:1`, () => {
          expect(contrast(token(ink, theme), token(surface, theme))).toBeGreaterThanOrEqual(4.5);
        });
      }
    }
  }
});
