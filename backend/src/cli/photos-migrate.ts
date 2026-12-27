import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { redactSecrets } from '../application/backup/backup-redact';
import { openPg } from '../application/backup/pg-connection';
import { migratePhotos } from '../application/photo-migration/photo-migration';
import { readPhotoMigrationSettings } from '../application/photo-migration/photo-migration-settings';
import { listLocalPhotos, updatePhotoUrl } from '../application/photo-migration/photo-migration-store';
import { createS3Client } from '../infrastructure/storage/s3-client';

const USAGE = [
  'Aufruf: npm run photos:migrate              Probelauf, ändert nichts',
  '        npm run photos:migrate -- --apply   kopiert die Fotos in S3_BUCKET und stellt die Adressen um',
].join('\n');

async function readLocal(uploadDir: string, key: string): Promise<Buffer | null> {
  try {
    return await readFile(join(uploadDir, key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

async function fetchPublic(url: string): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Antwort: HTTP ${response.status}.`);
  return Buffer.from(await response.arrayBuffer());
}

async function run(apply: boolean): Promise<void> {
  const settings = readPhotoMigrationSettings(process.env);
  const s3 = createS3Client(settings.s3);
  const client = openPg(settings.databaseUrl);
  await client.connect();
  try {
    const result = await migratePhotos(
      {
        listLocalPhotos: () => listLocalPhotos(client),
        readLocal: (key) => readLocal(settings.uploadDir, key),
        upload: async (key, body, contentType) => {
          await s3.send(
            new PutObjectCommand({ Bucket: settings.bucket, Key: key, Body: body, ContentType: contentType }),
          );
        },
        fetchPublic,
        updateUrl: (photo, newUrl) => updatePhotoUrl(client, photo, newUrl),
        log: (message) => console.log(message),
      },
      { publicUrlBase: settings.publicUrlBase, apply },
    );

    if (apply) {
      console.log(`${result.moved} von ${result.found} Fotodateien umgezogen. Die Dateien auf der Platte bleiben liegen.`);
    } else {
      console.log(`Probelauf: ${result.found - result.missing.length} Fotodateien würden umziehen. Nichts geändert.`);
      console.log('Umziehen mit: npm run photos:migrate -- --apply');
    }
    if (result.changed > 0) {
      console.log(`${result.changed} wurden während des Umzugs in der App geändert und nicht umgestellt.`);
    }
    if (result.missing.length > 0) {
      console.error(`${result.missing.length} Dateien fehlen auf der Platte, ihre Adresse bleibt unverändert:`);
      for (const photo of result.missing) console.error(`  ${photo.key}`);
      process.exitCode = 1;
    }
  } finally {
    await client.end();
    s3.destroy();
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--apply')) {
    console.error(USAGE);
    process.exitCode = args.some((arg) => arg === '--help' || arg === '-h') ? 0 : 1;
    return;
  }
  try {
    await run(args.includes('--apply'));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unbekannter Fehler';
    console.error(
      redactSecrets(message, [
        process.env.DATABASE_URL,
        process.env.S3_SECRET_ACCESS_KEY,
        process.env.S3_ACCESS_KEY_ID,
      ]),
    );
    console.error('Abgebrochen. Bereits umgezogene Fotos bleiben gültig, ein neuer Lauf macht beim Rest weiter.');
    process.exitCode = 1;
  }
}

void main();
