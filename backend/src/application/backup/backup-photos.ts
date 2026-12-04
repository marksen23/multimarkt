import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { assertStorageKey } from '../../domain/storage/storage-provider.interface';
import { openPg } from './pg-connection';

export function isSafeBackupFileName(name: string): boolean {
  try {
    assertStorageKey(name);
    return true;
  } catch {
    return false;
  }
}

/** Nur normale Dateien mit einem sicheren Namen. Unterordner und fremde Namen bleiben draußen. */
export async function listUploadFiles(uploadDir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(uploadDir, { withFileTypes: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return [];
    throw new Error(`Der Foto-Ordner lässt sich nicht lesen: ${uploadDir}`);
  }
  const names: string[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!isSafeBackupFileName(entry.name)) continue;
    names.push(entry.name);
  }
  names.sort();
  return names;
}

export async function copyNamedFiles(fromDir: string, toDir: string, names: string[]): Promise<void> {
  await mkdir(toDir, { recursive: true });
  for (const name of names) {
    if (!isSafeBackupFileName(name)) continue;
    await copyFile(join(fromDir, name), join(toDir, name));
  }
}

export async function readPhotoKeys(databaseUrl: string): Promise<string[]> {
  const client = openPg(databaseUrl);
  await client.connect();
  try {
    const result = await client.query<{ key: string | null }>(`
      SELECT storage_key AS key FROM item_photos
      UNION
      SELECT enhanced_storage_key AS key FROM item_photos
      WHERE enhanced_storage_key IS NOT NULL AND btrim(enhanced_storage_key) <> ''
    `);
    const keys = result.rows
      .map((row) => row.key?.trim() ?? '')
      .filter((key) => key.length > 0 && isSafeBackupFileName(key));
    return [...new Set(keys)].sort();
  } finally {
    await client.end();
  }
}

export async function countPublicTables(databaseUrl: string): Promise<number> {
  const client = openPg(databaseUrl);
  await client.connect();
  try {
    const result = await client.query<{ tables: string | number }>(`
      SELECT count(*)::int AS tables
      FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
    `);
    return Number(result.rows[0]?.tables ?? 0);
  } finally {
    await client.end();
  }
}
