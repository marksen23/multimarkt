import { restoreBackup } from '../application/backup/backup-runner';
import { redactSecrets } from '../application/backup/backup-redact';
import { readBackupSettings, secretsFrom } from '../application/backup/backup-settings';

async function main(): Promise<void> {
  const file = process.argv[2];
  if (!file || file === '--help' || file === '-h') {
    console.error('Aufruf: npm run backup:restore -- <sicherung.tar.gz>');
    console.error('DATABASE_URL muss auf eine leere Datenbank zeigen. Fotos landen in UPLOAD_DIR.');
    process.exitCode = file ? 0 : 1;
    return;
  }

  const settings = readBackupSettings(process.env);
  try {
    const result = await restoreBackup({
      archivePath: file,
      databaseUrl: settings.databaseUrl,
      uploadDir: settings.uploadDir,
    });
    console.log('Datenbank wiederhergestellt.');
    console.log(result.photoMessage);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unbekannter Fehler';
    console.error(redactSecrets(message, secretsFrom(settings)));
    process.exitCode = 1;
  }
}

void main();
