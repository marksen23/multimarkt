import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copyNamedFiles, listUploadFiles } from './backup-photos';

describe('listUploadFiles', () => {
  it('copies only safe file names and skips folders', async () => {
    const root = await mkdtemp(join(tmpdir(), 'resaleos-photos-'));
    const source = join(root, 'uploads');
    const target = join(root, 'out');
    await mkdir(join(source, 'nested'), { recursive: true });
    await writeFile(join(source, 'ok.jpg'), 'foto');
    await writeFile(join(source, 'bad name.jpg'), 'nein');
    await writeFile(join(source, 'nested', 'hidden.jpg'), 'nein');

    const names = await listUploadFiles(source);
    expect(names).toEqual(['ok.jpg']);
    await copyNamedFiles(source, target, names);
    await expect(listUploadFiles(target)).resolves.toEqual(['ok.jpg']);
  });

  it('treats a missing directory as no photos', async () => {
    await expect(listUploadFiles(join(tmpdir(), 'resaleos-missing-uploads'))).resolves.toEqual([]);
  });
});
