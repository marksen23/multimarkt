import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Versand nach dem Verkauf. Artikel, die beim Update schon verkauft sind,
 * bekommen `unknown`: Ob sie verschickt wurden, weiß die App nicht, und
 * sie sollen die Liste „Zu verschicken“ nicht füllen.
 */
export class AddSaleHandover1805000000000 implements MigrationInterface {
  name = 'AddSaleHandover1805000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE items
          ADD COLUMN IF NOT EXISTS handover_status TEXT,
          ADD COLUMN IF NOT EXISTS handed_over_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS tracking_number TEXT;
    `);
    await queryRunner.query(`
      UPDATE items
      SET handover_status = CASE WHEN status IN ('SOLD', 'ARCHIVED') THEN 'unknown' ELSE 'open' END
      WHERE handover_status IS NULL;
    `);
    await queryRunner.query(`
      ALTER TABLE items
          ALTER COLUMN handover_status SET DEFAULT 'open',
          ALTER COLUMN handover_status SET NOT NULL;
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_items_handover_status') THEN
              ALTER TABLE items
                  ADD CONSTRAINT chk_items_handover_status
                  CHECK (handover_status IN ('open', 'shipped', 'picked_up', 'unknown'));
          END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE items DROP CONSTRAINT IF EXISTS chk_items_handover_status;`);
    await queryRunner.query(`
      ALTER TABLE items
          DROP COLUMN IF EXISTS tracking_number,
          DROP COLUMN IF EXISTS handed_over_at,
          DROP COLUMN IF EXISTS handover_status;
    `);
  }
}
