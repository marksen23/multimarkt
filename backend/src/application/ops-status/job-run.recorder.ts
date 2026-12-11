import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobRunEntity, type JobRunStatus } from '../../infrastructure/database/entities/job-run.entity';
import { clipJobError } from './ops-status.logic';

const KEEP_PER_JOB = 40;

/**
 * Schreibt einen abgeschlossenen Job-Lauf. Ein Fehler hier darf den
 * Job nicht scheitern lassen: die Arbeit ist schon gelaufen.
 */
@Injectable()
export class JobRunRecorder {
  private readonly logger = new Logger(JobRunRecorder.name);

  constructor(@InjectRepository(JobRunEntity) private readonly runs: Repository<JobRunEntity>) {}

  async record(input: {
    jobKey: string;
    status: JobRunStatus;
    startedAt: Date;
    finishedAt: Date;
    error: string | null;
  }): Promise<void> {
    try {
      await this.runs.save(
        this.runs.create({
          jobKey: input.jobKey,
          status: input.status,
          startedAt: input.startedAt,
          finishedAt: input.finishedAt,
          error: clipJobError(input.error),
        }),
      );
    } catch (error) {
      this.logger.error(`Job-Lauf nicht gespeichert (${input.jobKey}): ${(error as Error).message}`);
      return;
    }
    try {
      await this.prune(input.jobKey);
    } catch (error) {
      this.logger.error(`Alte Job-Läufe nicht gelöscht (${input.jobKey}): ${(error as Error).message}`);
    }
  }

  private async prune(jobKey: string): Promise<void> {
    const stale = await this.runs.find({
      where: { jobKey },
      order: { finishedAt: 'DESC' },
      skip: KEEP_PER_JOB,
      select: { id: true },
    });
    if (stale.length === 0) return;
    await this.runs.delete(stale.map((row) => row.id));
  }
}
