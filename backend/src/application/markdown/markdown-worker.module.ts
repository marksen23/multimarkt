import { Module } from '@nestjs/common';
import { JobRunsModule } from '../ops-status/job-runs.module';
import { MarkdownProcessor } from './markdown.processor';
import { MarkdownModule } from './markdown.module';

/**
 * Consumer. Läuft im Web-Prozess (Coolify, ein Container) und bleibt
 * auch im optionalen Worker-Prozess registriert.
 */
@Module({
  imports: [MarkdownModule, JobRunsModule],
  providers: [MarkdownProcessor],
})
export class MarkdownWorkerModule {}
