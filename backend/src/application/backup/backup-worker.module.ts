import { Module } from '@nestjs/common';
import { BackupModule } from './backup.module';
import { BackupProcessor } from './backup.processor';

/**
 * Consumer. Läuft im Web-Prozess (Coolify, ein Container) und bleibt
 * auch im optionalen Worker-Prozess registriert.
 */
@Module({
  imports: [BackupModule],
  providers: [BackupProcessor],
})
export class BackupWorkerModule {}
