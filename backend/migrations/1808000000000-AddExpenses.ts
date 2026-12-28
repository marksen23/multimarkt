import { MigrationInterface, QueryRunner } from 'typeorm';

/** Ausgaben, die zu keinem einzelnen Artikel gehören. */
export class AddExpenses1808000000000 implements MigrationInterface {
  name = 'AddExpenses1808000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS expenses (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          spent_on DATE NOT NULL,
          amount_eur NUMERIC(10, 2) NOT NULL CHECK (amount_eur > 0),
          category TEXT NOT NULL,
          note TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_expenses_user_spent_on ON expenses(user_id, spent_on);`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS expenses;`);
  }
}
