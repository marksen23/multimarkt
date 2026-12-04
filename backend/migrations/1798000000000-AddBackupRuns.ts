import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Protokoll der automatischen Sicherung. CREATE ist idempotent: ein
 * zweites Anwenden derselben SQL-Anweisungen ändert nichts. TypeORM
 * führt die Migration nach dem ersten erfolgreichen Lauf nicht noch
 * einmal aus; die CI prüft das mit einem zweiten migration:run.
 */
export class AddBackupRuns1798000000000 implements MigrationInterface {
  name = 'AddBackupRuns1798000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS backup_runs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          status TEXT NOT NULL,
          trigger TEXT NOT NULL,
          started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          finished_at TIMESTAMPTZ,
          size_bytes BIGINT,
          target TEXT NOT NULL,
          target_path TEXT,
          error TEXT
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_backup_runs_started_at
          ON backup_runs (started_at DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_backup_runs_started_at;`);
    await queryRunner.query(`DROP TABLE IF EXISTS backup_runs;`);
  }
}
