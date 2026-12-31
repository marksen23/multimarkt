import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StoreZipWriter } from './store-zip';

describe('StoreZipWriter', () => {
  it('writes an archive piece by piece with readable names', () => {
    const zip = new StoreZipWriter(new Date('2026-12-31T12:00:00Z'));
    const parts = [
      zip.add({ name: 'ausgaben.csv', bytes: Buffer.from('a;b') }),
      zip.add({ name: 'belege/Müll & Kärtchen.pdf', bytes: Buffer.from('%PDF-1.4') }),
      zip.end(),
    ];
    const dir = mkdtempSync(join(tmpdir(), 'store-zip-'));
    try {
      const file = join(dir, 'test.zip');
      writeFileSync(file, Buffer.concat(parts));
      const script =
        'import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps({n: z.read(n).decode() for n in z.namelist()}))';
      const read = JSON.parse(execFileSync('python3', ['-c', script, file], { encoding: 'utf8' })) as unknown;
      expect(read).toEqual({ 'ausgaben.csv': 'a;b', 'belege/Müll & Kärtchen.pdf': '%PDF-1.4' });
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
