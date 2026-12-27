import type { PgClient } from '../backup/pg-connection';
import type { LocalPhoto } from './photo-migration';

const COLUMNS = {
  original: { url: 'url', key: 'storage_key' },
  enhanced: { url: 'enhanced_url', key: 'enhanced_storage_key' },
} as const;

/** Nur Fotos, deren Adresse noch auf die lokale Platte zeigt. */
export async function listLocalPhotos(client: PgClient): Promise<LocalPhoto[]> {
  const result = await client.query<LocalPhoto>(`
    SELECT id AS "photoId", 'original' AS variant, url, storage_key AS key
    FROM item_photos
    WHERE url LIKE '/uploads/%'
    UNION ALL
    SELECT id AS "photoId", 'enhanced' AS variant, enhanced_url AS url, enhanced_storage_key AS key
    FROM item_photos
    WHERE enhanced_url LIKE '/uploads/%' AND enhanced_storage_key IS NOT NULL
    ORDER BY "photoId", variant DESC
  `);
  return result.rows;
}

export async function updatePhotoUrl(client: PgClient, photo: LocalPhoto, newUrl: string): Promise<boolean> {
  const column = COLUMNS[photo.variant];
  const result = await client.query(
    `UPDATE item_photos SET ${column.url} = $1 WHERE id = $2 AND ${column.url} = $3 AND ${column.key} = $4`,
    [newUrl, photo.photoId, photo.url, photo.key],
  );
  return result.rowCount === 1;
}
