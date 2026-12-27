import { resolve } from 'node:path';
import { isPublicHttpsUrl } from '../../domain/listing/public-photo-url';
import type { S3ClientOptions } from '../../infrastructure/storage/s3-client';

export interface PhotoMigrationSettings {
  databaseUrl: string;
  uploadDir: string;
  bucket: string;
  publicUrlBase: string;
  s3: S3ClientOptions;
}

/** Dieselben Variablen wie die laufende App. Wirft, bevor etwas angefasst wird. */
export function readPhotoMigrationSettings(env: NodeJS.ProcessEnv, cwd = process.cwd()): PhotoMigrationSettings {
  const value = (name: string): string => env[name]?.trim() ?? '';
  const missing = [
    'DATABASE_URL',
    'S3_BUCKET',
    'S3_ACCESS_KEY_ID',
    'S3_SECRET_ACCESS_KEY',
    'S3_PUBLIC_URL_BASE',
  ].filter((name) => !value(name));
  if (missing.length > 0) throw new Error(`Es fehlt: ${missing.join(', ')}.`);
  if (!isPublicHttpsUrl(value('S3_PUBLIC_URL_BASE'))) {
    throw new Error('S3_PUBLIC_URL_BASE muss eine öffentliche Adresse mit https:// sein.');
  }
  return {
    databaseUrl: value('DATABASE_URL'),
    uploadDir: resolve(cwd, value('UPLOAD_DIR') || 'uploads'),
    bucket: value('S3_BUCKET'),
    publicUrlBase: value('S3_PUBLIC_URL_BASE'),
    s3: {
      region: value('S3_REGION'),
      endpoint: value('S3_ENDPOINT'),
      accessKeyId: value('S3_ACCESS_KEY_ID'),
      secretAccessKey: value('S3_SECRET_ACCESS_KEY'),
    },
  };
}
