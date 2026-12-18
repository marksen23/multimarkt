import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Angebotsabgleich: letzter Stand eines eBay-Angebots an der Kanal-Karte.
 * ADD COLUMN ist idempotent. Der Artikel und der Verkauf bleiben unberührt.
 */
export class AddEbayOfferSync1801000000000 implements MigrationInterface {
  name = 'AddEbayOfferSync1801000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE marketplace_projections
          ADD COLUMN IF NOT EXISTS external_status TEXT,
          ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS price_adjusted BOOLEAN NOT NULL DEFAULT FALSE;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE marketplace_projections DROP COLUMN IF EXISTS price_adjusted;`);
    await queryRunner.query(`ALTER TABLE marketplace_projections DROP COLUMN IF EXISTS last_synced_at;`);
    await queryRunner.query(`ALTER TABLE marketplace_projections DROP COLUMN IF EXISTS external_status;`);
  }
}
