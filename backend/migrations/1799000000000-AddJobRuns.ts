import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Läufe der geplanten Jobs außer der Sicherung (die hat backup_runs).
 * CREATE ist idempotent. TypeORM führt die Migration nach dem ersten
 * erfolgreichen Lauf nicht noch einmal aus.
 */
export class AddJobRuns1799000000000 implements MigrationInterface {
  name = 'AddJobRuns1799000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS job_runs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          job_key TEXT NOT NULL,
          status TEXT NOT NULL,
          started_at TIMESTAMPTZ NOT NULL,
          finished_at TIMESTAMPTZ NOT NULL,
          error TEXT
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_job_runs_key_finished
          ON job_runs (job_key, finished_at DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_job_runs_key_finished;`);
    await queryRunner.query(`DROP TABLE IF EXISTS job_runs;`);
  }
}
