import { executeBackup } from '../application/backup/backup-runner';
import { redactSecrets } from '../application/backup/backup-redact';
import { readBackupSettings, secretsFrom } from '../application/backup/backup-settings';

async function main(): Promise<void> {
  const settings = readBackupSettings(process.env);
  try {
    const result = await executeBackup(settings);
    for (const warning of result.warnings) console.error(warning);
    console.log(result.localPath ?? result.targetPath);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unbekannter Fehler';
    console.error(redactSecrets(message, secretsFrom(settings)));
    process.exitCode = 1;
  }
}

void main();
