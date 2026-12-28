import { afterEach, describe, expect, it, vi } from 'vitest';
import { canSharePhotos, photosFromArchive, sharePhotos } from './share-photos';

/** Gleicher Aufbau wie `buildStoreZip` im Backend, ohne Zentralverzeichnis. */
function archive(entries: Array<{ name: string; bytes: number[] }>, method = 0): ArrayBuffer {
  const parts: number[] = [];
  for (const { name, bytes } of entries) {
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(8, method, true);
    header.setUint32(18, bytes.length, true);
    header.setUint32(22, bytes.length, true);
    header.setUint16(26, name.length, true);
    parts.push(...new Uint8Array(header.buffer), ...new TextEncoder().encode(name), ...bytes);
  }
  parts.push(0x50, 0x4b, 0x01, 0x02, ...new Array<number>(42).fill(0));
  return new Uint8Array(parts).buffer;
}

const photo = new File(['x'], '01.jpg', { type: 'image/jpeg' });
const failWith = (name: string) => vi.fn().mockRejectedValue(new DOMException('', name));

afterEach(() => vi.unstubAllGlobals());

describe('photosFromArchive', () => {
  it('liefert Fotos in Reihenfolge mit Name, Typ und unverändertem Inhalt', async () => {
    const files = photosFromArchive(
      archive([
        { name: '01.jpg', bytes: [1, 2, 3] },
        { name: '02.webp', bytes: [0x50, 0x4b, 0x03, 0x04] },
      ]),
    );
    expect(files.map((f) => [f.name, f.type])).toEqual([
      ['01.jpg', 'image/jpeg'],
      ['02.webp', 'image/webp'],
    ]);
    expect([...new Uint8Array(await files[0].arrayBuffer())]).toEqual([1, 2, 3]);
    expect([...new Uint8Array(await files[1].arrayBuffer())]).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });

  it('lehnt leere, abgeschnittene und komprimierte Archive ab', () => {
    const complete = archive([{ name: '01.jpg', bytes: [1, 2, 3] }]);
    expect(() => photosFromArchive(new ArrayBuffer(0))).toThrow();
    expect(() => photosFromArchive(complete.slice(0, 38))).toThrow();
    expect(() => photosFromArchive(archive([{ name: '01.jpg', bytes: [1] }], 8))).toThrow();
  });
});

describe('Teilen-Menü', () => {
  it('ist ohne canShare nicht verfügbar', () => {
    vi.stubGlobal('navigator', {});
    expect(canSharePhotos()).toBe(false);
  });

  it('unterscheidet geteilt, abgebrochen und „braucht einen neuen Tipp“', async () => {
    vi.stubGlobal('navigator', { share: vi.fn().mockResolvedValue(undefined) });
    expect(await sharePhotos([photo])).toBe('shared');
    vi.stubGlobal('navigator', { share: failWith('AbortError') });
    expect(await sharePhotos([photo])).toBe('cancelled');
    vi.stubGlobal('navigator', { share: failWith('NotAllowedError') });
    expect(await sharePhotos([photo])).toBe('needs-tap');
    vi.stubGlobal('navigator', { share: failWith('DataError') });
    await expect(sharePhotos([photo])).rejects.toThrow();
  });
});
