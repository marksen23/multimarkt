import { extname } from 'node:path';
import { assertStorageKey } from '../../domain/storage/storage-provider.interface';

/** Eine Datei auf der lokalen Platte, auf die eine Spalte in `item_photos` zeigt. */
export interface LocalPhoto {
  photoId: string;
  variant: 'original' | 'enhanced';
  url: string;
  key: string;
}

export interface PhotoMigrationDeps {
  listLocalPhotos(): Promise<LocalPhoto[]>;
  /** `null`, wenn die Datei auf der Platte fehlt. */
  readLocal(key: string): Promise<Buffer | null>;
  upload(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Holt die Datei so, wie eBay sie holt: ohne Zugangsdaten über die öffentliche Adresse. */
  fetchPublic(url: string): Promise<Buffer>;
  /** Ändert nur, wenn noch die alte Adresse dasteht. `false`, wenn nichts geändert wurde. */
  updateUrl(photo: LocalPhoto, newUrl: string): Promise<boolean>;
  log(message: string): void;
}

export interface PhotoMigrationResult {
  found: number;
  moved: number;
  missing: LocalPhoto[];
  /** Während des Umzugs in der App geändert oder gelöscht. */
  changed: number;
}

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
};

export function contentTypeFor(key: string): string {
  return CONTENT_TYPES[extname(key).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * Kopiert lokale Fotos in den Bucket und stellt danach die Adresse in der
 * Datenbank um. Lokale Dateien bleiben liegen. Ein Abbruch ist harmlos: ein
 * neuer Lauf findet nur noch die Fotos, deren Adresse nicht umgestellt ist.
 *
 * Vor der ersten Änderung an der Datenbank muss ein hochgeladenes Foto über
 * die öffentliche Adresse abrufbar sein. Sonst zeigte jedes Foto ins Leere.
 */
export async function migratePhotos(
  deps: PhotoMigrationDeps,
  options: { publicUrlBase: string; apply: boolean },
): Promise<PhotoMigrationResult> {
  const base = options.publicUrlBase.replace(/\/+$/, '');
  const photos = await deps.listLocalPhotos();
  const result: PhotoMigrationResult = { found: photos.length, moved: 0, missing: [], changed: 0 };
  let publicAccessChecked = false;

  for (const photo of photos) {
    assertStorageKey(photo.key);
    const body = await deps.readLocal(photo.key);
    if (!body) {
      result.missing.push(photo);
      continue;
    }
    if (!options.apply) continue;

    const newUrl = `${base}/${photo.key}`;
    await deps.upload(photo.key, body, contentTypeFor(photo.key));
    if (!publicAccessChecked) {
      await assertPublic(deps, newUrl, body);
      publicAccessChecked = true;
    }
    if (await deps.updateUrl(photo, newUrl)) result.moved += 1;
    else result.changed += 1;
    if (result.moved > 0 && result.moved % 25 === 0) deps.log(`${result.moved} von ${photos.length} umgezogen.`);
  }
  return result;
}

async function assertPublic(deps: PhotoMigrationDeps, url: string, expected: Buffer): Promise<void> {
  let reason = 'Der Inhalt stimmt nicht überein.';
  try {
    if ((await deps.fetchPublic(url)).equals(expected)) return;
  } catch (error) {
    reason = error instanceof Error ? error.message : 'Unbekannter Fehler';
  }
  throw new Error(
    `Das erste Foto ist hochgeladen, aber unter ${url} nicht öffentlich abrufbar. ${reason} ` +
      'Prüfe S3_PUBLIC_URL_BASE und den öffentlichen Zugriff auf den Bucket. An der Datenbank wurde nichts geändert.',
  );
}
