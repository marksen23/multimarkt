import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bestellabruf: Scope-Stand an der eBay-Verbindung und die erkannten
 * Verkäufe. CREATE und ADD COLUMN sind idempotent.
 */
export class AddEbayOrderSync1800000000000 implements MigrationInterface {
  name = 'AddEbayOrderSync1800000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE ebay_connections
          ADD COLUMN IF NOT EXISTS granted_scopes TEXT,
          ADD COLUMN IF NOT EXISTS fulfillment_scope TEXT;
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS detected_ebay_sales (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
          ebay_order_id TEXT NOT NULL,
          ebay_line_item_id TEXT NOT NULL,
          projection_id UUID REFERENCES marketplace_projections (id) ON DELETE SET NULL,
          item_id UUID REFERENCES items (id) ON DELETE SET NULL,
          status TEXT NOT NULL,
          sale_price_eur NUMERIC(10, 2) NOT NULL,
          shipping_eur NUMERIC(10, 2),
          paid_eur NUMERIC(10, 2),
          currency TEXT NOT NULL DEFAULT 'EUR',
          sold_at TIMESTAMPTZ NOT NULL,
          buyer TEXT,
          title TEXT,
          sku TEXT,
          listing_id TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT uq_detected_ebay_sales_line UNIQUE (user_id, ebay_order_id, ebay_line_item_id),
          CONSTRAINT chk_detected_ebay_sales_status CHECK (status IN ('pending', 'confirmed', 'dismissed', 'unmatched'))
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_detected_ebay_sales_user_status
          ON detected_ebay_sales (user_id, status);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_detected_ebay_sales_user_status;`);
    await queryRunner.query(`DROP TABLE IF EXISTS detected_ebay_sales;`);
    await queryRunner.query(`ALTER TABLE ebay_connections DROP COLUMN IF EXISTS fulfillment_scope;`);
    await queryRunner.query(`ALTER TABLE ebay_connections DROP COLUMN IF EXISTS granted_scopes;`);
  }
}
