import type { PhotoBackupMode } from './backup-settings';
import { isSafeBackupFileName } from './backup-photos';

export interface BackupManifest {
  format: 1;
  createdAt: string;
  photoMode: PhotoBackupMode;
  photoBucket: string | null;
  photoKeys: string[];
  databaseFile: 'database.dump';
  photosDir: 'photos' | null;
}

export function parseManifest(raw: unknown): BackupManifest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Die Sicherung hat kein lesbares Manifest.');
  }
  const body = raw as Partial<BackupManifest>;
  if (body.format !== 1) throw new Error('Diese Sicherung hat ein unbekanntes Format.');
  if (body.photoMode !== 'archive' && body.photoMode !== 's3-manifest') {
    throw new Error('Das Manifest nennt keinen bekannten Foto-Modus.');
  }
  if (body.databaseFile !== 'database.dump') {
    throw new Error('Die Sicherung enthält keinen Datenbank-Dump.');
  }
  const photoKeys = Array.isArray(body.photoKeys)
    ? body.photoKeys.filter((key): key is string => typeof key === 'string' && isSafeBackupFileName(key))
    : [];
  return {
    format: 1,
    createdAt: typeof body.createdAt === 'string' ? body.createdAt : '',
    photoMode: body.photoMode,
    photoBucket: typeof body.photoBucket === 'string' ? body.photoBucket : null,
    photoKeys,
    databaseFile: 'database.dump',
    photosDir: body.photoMode === 'archive' ? 'photos' : null,
  };
}
