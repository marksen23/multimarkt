import { resolve } from 'node:path';

export const DEFAULT_BACKUP_CRON = '0 3 * * *';
export const DEFAULT_BACKUP_TIMEZONE = 'Europe/Berlin';
export const DEFAULT_BACKUP_DIR = '/data/backups';
export const DEFAULT_RETAIN_DAILY = 7;
export const DEFAULT_RETAIN_WEEKLY = 4;
export const DEFAULT_S3_PREFIX = 'resaleos-backups/';

export type PhotoBackupMode = 'archive' | 's3-manifest';

export interface BackupS3Target {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  prefix: string;
  /** Bucket ist gesetzt, die Schlüssel fehlen. Der Lauf meldet das, der Prozess bleibt. */
  complete: boolean;
}

export interface BackupSettings {
  enabled: boolean;
  cron: string;
  timezone: string;
  /** Leerer String: keine lokale Kopie. */
  backupDir: string;
  retainDaily: number;
  retainWeekly: number;
  uploadDir: string;
  databaseUrl: string;
  photoMode: PhotoBackupMode;
  photoBucket: string | null;
  s3: BackupS3Target | null;
  cronReplaced: boolean;
  timezoneReplaced: boolean;
}

const DISABLED = new Set(['false', '0', 'off', 'no']);

export function backupEnabled(value: string | undefined): boolean {
  if (value == null || value.trim() === '') return true;
  return !DISABLED.has(value.trim().toLowerCase());
}

/** Fünf Felder, nur Ziffern und die üblichen Cron-Zeichen. Keine Wochentagsnamen. */
export function isFiveFieldCron(value: string): boolean {
  const fields = value.trim().split(/\s+/);
  if (fields.length !== 5) return false;
  return fields.every((field) => /^[\d*/,-]+$/.test(field));
}

export function isValidTimeZone(value: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function positiveInt(value: string | undefined, fallback: number, min: number): number {
  if (value == null || value.trim() === '') return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min) return fallback;
  return parsed;
}

function readS3(env: NodeJS.ProcessEnv): BackupS3Target | null {
  const bucket = env.BACKUP_S3_BUCKET?.trim() ?? '';
  if (!bucket) return null;
  const accessKeyId = env.BACKUP_S3_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = env.BACKUP_S3_SECRET_ACCESS_KEY?.trim() ?? '';
  const endpoint = env.BACKUP_S3_ENDPOINT?.trim() || undefined;
  const prefixRaw = env.BACKUP_S3_PREFIX?.trim() ?? '';
  let prefix = prefixRaw || DEFAULT_S3_PREFIX;
  if (!prefix.endsWith('/')) prefix = `${prefix}/`;
  return {
    bucket,
    region: env.BACKUP_S3_REGION?.trim() || 'auto',
    endpoint,
    accessKeyId,
    secretAccessKey,
    prefix,
    complete: Boolean(accessKeyId && secretAccessKey),
  };
}

export function readBackupSettings(env: NodeJS.ProcessEnv, cwd = process.cwd()): BackupSettings {
  const rawCron = env.BACKUP_CRON?.trim() ?? '';
  const cronReplaced = rawCron !== '' && !isFiveFieldCron(rawCron);
  const cron = !rawCron || cronReplaced ? DEFAULT_BACKUP_CRON : rawCron;

  const rawTz = env.BACKUP_TIMEZONE?.trim() ?? '';
  const timezoneReplaced = rawTz !== '' && !isValidTimeZone(rawTz);
  const timezone = !rawTz || timezoneReplaced ? DEFAULT_BACKUP_TIMEZONE : rawTz;

  const backupDir = env.BACKUP_DIR === undefined ? DEFAULT_BACKUP_DIR : env.BACKUP_DIR.trim();
  const uploadRaw = env.UPLOAD_DIR?.trim() || 'uploads';
  const photoBucket = env.S3_BUCKET?.trim() || null;

  return {
    enabled: backupEnabled(env.BACKUP_ENABLED),
    cron,
    timezone,
    backupDir,
    retainDaily: positiveInt(env.BACKUP_RETAIN_DAILY, DEFAULT_RETAIN_DAILY, 1),
    retainWeekly: positiveInt(env.BACKUP_RETAIN_WEEKLY, DEFAULT_RETAIN_WEEKLY, 0),
    uploadDir: resolve(cwd, uploadRaw),
    databaseUrl: env.DATABASE_URL?.trim() ?? '',
    photoMode: photoBucket ? 's3-manifest' : 'archive',
    photoBucket,
    s3: readS3(env),
    cronReplaced,
    timezoneReplaced,
  };
}

export function targetLabel(settings: Pick<BackupSettings, 'backupDir' | 's3'>): string {
  const local = settings.backupDir ? `Ordner ${settings.backupDir}` : '';
  const remote = settings.s3 ? `S3 (${settings.s3.bucket})` : '';
  if (local && remote) return `${local} und ${remote}`;
  if (local) return local;
  if (remote) return remote;
  return 'Kein Ziel';
}

export function secretsFrom(settings: BackupSettings): string[] {
  const secrets: string[] = [];
  if (settings.databaseUrl) {
    secrets.push(settings.databaseUrl);
    try {
      const url = new URL(settings.databaseUrl);
      if (url.password) secrets.push(decodeURIComponent(url.password));
    } catch {
      // Die Adresse ist ungültig. Der Lauf meldet das separat.
    }
  }
  if (settings.s3?.secretAccessKey) secrets.push(settings.s3.secretAccessKey);
  if (settings.s3?.accessKeyId) secrets.push(settings.s3.accessKeyId);
  return secrets;
}
