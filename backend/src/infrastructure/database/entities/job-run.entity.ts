import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type JobRunStatus = 'succeeded' | 'failed';

/**
 * Ein abgeschlossener Lauf eines geplanten Jobs. Die Sicherung hat
 * zusätzlich backup_runs; hier landen die anderen Takte, damit der
 * Betriebsstatus Erfolg und Fehler auch nach einem Neustart kennt.
 */
@Entity('job_runs')
export class JobRunEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'job_key', type: 'text' })
  jobKey: string;

  @Column({ type: 'text' })
  status: JobRunStatus;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'finished_at', type: 'timestamptz' })
  finishedAt: Date;

  @Column({ type: 'text', nullable: true })
  error: string | null;
}
