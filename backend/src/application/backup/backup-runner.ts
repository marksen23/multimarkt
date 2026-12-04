import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, stat, unlink, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { assertSafeArchiveEntries, backupArchiveName, parseBackupInstant } from './backup-names';
import { assertClientMajor, runCommand } from './backup-command';
import { parseManifest, type BackupManifest } from './backup-manifest';
import { backupS3Client, deleteKey, listKeys, uploadFile } from './backup-object-store';
import { pgDumpArgs, pgProcessEnv, pgRestoreArgs } from './backup-pg';
import { copyNamedFiles, countPublicTables, listUploadFiles, readPhotoKeys } from './backup-photos';
import { selectBackupsToDelete } from './backup-retention';
import { targetLabel, type BackupSettings, type BackupS3Target } from './backup-settings';

export interface BackupResult {
  sizeBytes: number;
  targetPath: string;
  targetLabel: string;
  localPath: string | null;
  warnings: string[];
}

export async function executeBackup(settings: BackupSettings, now = new Date()): Promise<BackupResult> {
  if (!settings.databaseUrl) throw new Error('DATABASE_URL fehlt.');
  if (!settings.backupDir && !settings.s3) {
    throw new Error('Kein Sicherungsziel. Setze BACKUP_DIR oder BACKUP_S3_BUCKET.');
  }
  if (settings.s3 && !settings.s3.complete) {
    throw new Error(
      'BACKUP_S3_BUCKET ist gesetzt, aber BACKUP_S3_ACCESS_KEY_ID oder BACKUP_S3_SECRET_ACCESS_KEY fehlt.',
    );
  }

  const warnings: string[] = [];
  const workDir = await mkdtemp(join(tmpdir(), 'resaleos-backup-'));
  const dumpBin = process.env.PG_DUMP_BIN || 'pg_dump';
  try {
    if (settings.backupDir) await ensureBackupDir(settings.backupDir);
    await assertClientMajor(dumpBin, 16, process.env);
    const { env, database } = pgProcessEnv(settings.databaseUrl);
    const dumpPath = join(workDir, 'database.dump');
    await runCommand(dumpBin, pgDumpArgs(database, dumpPath), env);

    const manifest = await writePhotoPayload(settings, workDir, now, warnings);
    await writeFile(join(workDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

    const fileName = chooseArchiveName(settings.backupDir, now);
    const archivePath = settings.backupDir ? join(settings.backupDir, fileName) : join(workDir, fileName);
    await createTar(workDir, archivePath);
    const sizeBytes = (await stat(archivePath)).size;

    let s3Uri: string | null = null;
    if (settings.s3) {
      s3Uri = await uploadAndRetain(settings.s3, settings, archivePath, fileName, warnings);
    }
    if (settings.backupDir) {
      try {
        await retainLocal(settings);
      } catch (error) {
        warnings.push(
          `Ältere Sicherungen im Ordner konnten nicht gelöscht werden: ${(error as Error).message}`,
        );
      }
    }

    const localPath = settings.backupDir ? archivePath : null;
    const targetPath = [localPath, s3Uri].filter((part) => part).join(' · ');
    return {
      sizeBytes,
      targetPath,
      targetLabel: targetLabel(settings),
      localPath,
      warnings,
    };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

export async function restoreBackup(input: {
  archivePath: string;
  databaseUrl: string;
  uploadDir: string;
}): Promise<{ photoMessage: string }> {
  if (!input.databaseUrl) throw new Error('DATABASE_URL fehlt.');
  const archivePath = resolve(input.archivePath);
  try {
    const info = await stat(archivePath);
    if (!info.isFile()) throw new Error(`Die Sicherung ist keine Datei: ${archivePath}`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`Die Sicherung wurde nicht gefunden: ${archivePath}`);
    }
    throw error;
  }

  const restoreBin = process.env.PG_RESTORE_BIN || 'pg_restore';
  await assertClientMajor(restoreBin, 16, process.env);
  const tables = await countPublicTables(input.databaseUrl);
  if (tables > 0) {
    throw new Error(
      'Die Datenbank ist nicht leer. Die Wiederherstellung läuft nur in eine leere Datenbank, damit nichts überschrieben wird.',
    );
  }

  const workDir = await mkdtemp(join(tmpdir(), 'resaleos-restore-'));
  try {
    const listing = await runCommand('tar', ['-tzf', archivePath], process.env);
    assertSafeArchiveEntries(listing.stdout);
    await runCommand('tar', ['-xzf', archivePath, '-C', workDir], process.env);
    const manifestPath = join(workDir, 'manifest.json');
    assertInside(workDir, manifestPath);
    const manifest = parseManifest(JSON.parse(await readFile(manifestPath, 'utf8')));
    const dumpPath = join(workDir, manifest.databaseFile);
    assertInside(workDir, dumpPath);
    await stat(dumpPath);

    const { env, database } = pgProcessEnv(input.databaseUrl);
    await runCommand(restoreBin, pgRestoreArgs(database, dumpPath), env);

    if (manifest.photoMode === 's3-manifest') {
      const where = manifest.photoBucket ? `im S3-Bucket ${manifest.photoBucket}` : 'im S3-Speicher';
      const count = manifest.photoKeys.length;
      const keys = count === 1 ? 'denselben Schlüssel' : `dieselben ${count} Schlüssel`;
      return { photoMessage: `Fotos bleiben ${where}. Die Datenbank verweist auf ${keys}.` };
    }

    const photosDir = join(workDir, 'photos');
    assertInside(workDir, photosDir);
    const names = await listUploadFiles(photosDir);
    await copyNamedFiles(photosDir, input.uploadDir, names);
    const noun = names.length === 1 ? 'Foto' : 'Fotos';
    return { photoMessage: `${names.length} ${noun} nach ${input.uploadDir} kopiert.` };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

async function ensureBackupDir(backupDir: string): Promise<void> {
  try {
    await mkdir(backupDir, { recursive: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EACCES' || code === 'EPERM') {
      throw new Error(
        `Der Ordner für Sicherungen ist nicht beschreibbar: ${backupDir}. In Coolify den Speicher einhängen und dem Benutzer 1001 geben.`,
      );
    }
    throw error;
  }
}

function chooseArchiveName(backupDir: string, now: Date): string {
  const first = backupArchiveName(now);
  if (!backupDir || !existsSync(join(backupDir, first))) return first;
  return backupArchiveName(now, randomBytes(3).toString('hex'));
}

async function writePhotoPayload(
  settings: BackupSettings,
  workDir: string,
  now: Date,
  warnings: string[],
): Promise<BackupManifest> {
  const dbKeys = await readPhotoKeys(settings.databaseUrl);
  if (settings.photoMode === 's3-manifest') {
    return {
      format: 1,
      createdAt: now.toISOString(),
      photoMode: 's3-manifest',
      photoBucket: settings.photoBucket,
      photoKeys: dbKeys,
      databaseFile: 'database.dump',
      photosDir: null,
    };
  }

  const files = await listUploadFiles(settings.uploadDir);
  const present = new Set(files);
  const missing = dbKeys.filter((key) => !present.has(key));
  if (missing.length === 1) {
    warnings.push('1 Foto steht in der Datenbank, die Datei fehlt im Ordner.');
  } else if (missing.length > 1) {
    warnings.push(`${missing.length} Fotos stehen in der Datenbank, die Dateien fehlen im Ordner.`);
  }
  await copyNamedFiles(settings.uploadDir, join(workDir, 'photos'), files);
  return {
    format: 1,
    createdAt: now.toISOString(),
    photoMode: 'archive',
    photoBucket: null,
    photoKeys: files,
    databaseFile: 'database.dump',
    photosDir: 'photos',
  };
}

async function createTar(workDir: string, destination: string): Promise<void> {
  const entries = ['manifest.json', 'database.dump'];
  try {
    await stat(join(workDir, 'photos'));
    entries.push('photos');
  } catch {
    // S3-Manifest: die Fotos liegen schon im Bucket, hier ist nur die Liste.
  }
  await runCommand('tar', ['-czf', destination, '-C', workDir, ...entries], process.env);
}

async function uploadAndRetain(
  target: BackupS3Target,
  settings: BackupSettings,
  archivePath: string,
  fileName: string,
  warnings: string[],
): Promise<string> {
  const client = backupS3Client(target);
  const key = `${target.prefix}${fileName}`;
  try {
    await uploadFile(client, target.bucket, key, archivePath);
    try {
      await retainRemote(client, target, settings);
    } catch (error) {
      warnings.push(
        `Ältere Sicherungen im S3-Bucket konnten nicht gelöscht werden: ${(error as Error).message}`,
      );
    }
  } finally {
    client.destroy();
  }
  return `s3://${target.bucket}/${key}`;
}

async function retainRemote(
  client: ReturnType<typeof backupS3Client>,
  target: BackupS3Target,
  settings: BackupSettings,
): Promise<void> {
  const keys = await listKeys(client, target.bucket, target.prefix);
  const artifacts: Array<{ name: string; createdAt: Date; key: string }> = [];
  for (const key of keys) {
    const name = key.startsWith(target.prefix) ? key.slice(target.prefix.length) : key;
    if (!name || name.includes('/')) continue;
    const createdAt = parseBackupInstant(name);
    if (!createdAt) continue;
    artifacts.push({ name, createdAt, key });
  }
  const doomed = selectBackupsToDelete(artifacts, {
    retainDaily: settings.retainDaily,
    retainWeekly: settings.retainWeekly,
  });
  for (const item of doomed) await deleteKey(client, target.bucket, item.key);
}

async function retainLocal(settings: BackupSettings): Promise<void> {
  const names = await readdir(settings.backupDir);
  const artifacts: Array<{ name: string; createdAt: Date }> = [];
  for (const name of names) {
    const createdAt = parseBackupInstant(name);
    if (!createdAt) continue;
    artifacts.push({ name, createdAt });
  }
  const doomed = selectBackupsToDelete(artifacts, {
    retainDaily: settings.retainDaily,
    retainWeekly: settings.retainWeekly,
  });
  for (const item of doomed) await unlink(join(settings.backupDir, item.name));
}

function assertInside(root: string, candidate: string): void {
  const base = resolve(root);
  const target = resolve(candidate);
  const prefix = base.endsWith(sep) ? base : base + sep;
  if (target !== base && !target.startsWith(prefix)) {
    throw new Error('Die Sicherung enthält einen unsicheren Pfad.');
  }
}
