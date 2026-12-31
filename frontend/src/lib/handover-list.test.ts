import { describe, expect, it } from 'vitest';
import type { HandoverEntry } from '../api/types';
import { doneStatus, handoverMeta, handoverToast } from './handover-list';

const entry: HandoverEntry = {
  bundleTitle: null,
  parts: [{ itemId: 'a', title: 'Jacke', storageLocation: null, privateNote: null }],
  buyer: 'Max',
  portal: 'Kleinanzeigen',
  method: 'shipping',
  soldOn: '2026-12-24',
};

describe('handoverMeta', () => {
  it('lists what is known and skips the rest', () => {
    expect(handoverMeta(entry)).toBe('Versand · Max · Kleinanzeigen · verkauft am 24.12.2026');
    expect(handoverMeta({ ...entry, method: 'pickup', buyer: null, portal: null, soldOn: null })).toBe('Abholung');
  });
});

describe('done status', () => {
  it('hands over pickups and ships the rest', () => {
    expect(doneStatus('pickup')).toBe('picked_up');
    expect(doneStatus('shipping')).toBe('shipped');
  });

  it('names the bundle size when more than one item changes', () => {
    expect(handoverToast('shipped', 1)).toBe('Als verschickt markiert.');
    expect(handoverToast('picked_up', 3)).toBe('Als übergeben markiert. Gilt für alle 3 Artikel im Bundle.');
  });
});
