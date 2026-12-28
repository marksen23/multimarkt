import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Belege zu Ausgaben und Einkäufen. Der Inhalt liegt in der Datenbank:
 * nie öffentlich abrufbar und immer im Postgres-Dump der Nacht-Sicherung.
 */
export class AddReceipts1809000000000 implements MigrationInterface {
  name = 'AddReceipts1809000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS receipts (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expense_id UUID REFERENCES expenses(id) ON DELETE CASCADE,
          item_id UUID REFERENCES items(id) ON DELETE CASCADE,
          filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          content BYTEA NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CHECK (num_nonnulls(expense_id, item_id) = 1)
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_receipts_expense ON receipts(expense_id);`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_receipts_item ON receipts(item_id);`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS receipts;`);
  }
}
