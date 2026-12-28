import { Module } from '@nestjs/common';
import { AnkaufModule } from './ankauf.module';
import { AnkaufWatchProcessor } from './ankauf-watch.processor';

/** Consumer. Läuft im Web-Prozess und bleibt im optionalen Worker registriert. */
@Module({
  imports: [AnkaufModule],
  providers: [AnkaufWatchProcessor],
})
export class AnkaufWatchWorkerModule {}
