import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type BackupRunStatus = 'running' | 'succeeded' | 'failed';
export type BackupRunTrigger = 'schedule' | 'manual';

/**
 * Eine Zeile pro Sicherungsversuch. Der Prozess bleibt auch bei einem
 * Fehler stehen; die Zeile trägt dann status `failed` und den Text.
 */
@Entity('backup_runs')
export class BackupRunEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  status: BackupRunStatus;

  @Column({ type: 'text' })
  trigger: BackupRunTrigger;

  @Column({ name: 'started_at', type: 'timestamptz', default: () => 'now()' })
  startedAt: Date;

  @Column({ name: 'finished_at', type: 'timestamptz', nullable: true })
  finishedAt: Date | null;

  @Column({
    name: 'size_bytes',
    type: 'bigint',
    nullable: true,
    transformer: {
      to: (value: number | null) => value,
      from: (value: string | number | null) => (value == null ? null : Number(value)),
    },
  })
  sizeBytes: number | null;

  @Column({ type: 'text' })
  target: string;

  @Column({ name: 'target_path', type: 'text', nullable: true })
  targetPath: string | null;

  @Column({ type: 'text', nullable: true })
  error: string | null;
}
