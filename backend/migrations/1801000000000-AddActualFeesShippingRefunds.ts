import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Echte Gebühren, Verkäufer-Versand und Retouren.
 * CREATE, ADD COLUMN und der Rückfüll-INSERT sind idempotent.
 * Bestehende Gebühren und Versandkosten gelten als geschätzt, bis sie
 * später als echt erfasst werden.
 */
export class AddActualFeesShippingRefunds1801000000000 implements MigrationInterface {
  name = 'AddActualFeesShippingRefunds1801000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE items
          ADD COLUMN IF NOT EXISTS sale_fee_source TEXT,
          ADD COLUMN IF NOT EXISTS sale_shipping_source TEXT,
          ADD COLUMN IF NOT EXISTS sale_buyer_shipping_eur NUMERIC(10, 2);
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_items_sale_fee_source') THEN
              ALTER TABLE items
                  ADD CONSTRAINT chk_items_sale_fee_source
                  CHECK (sale_fee_source IS NULL OR sale_fee_source IN ('estimated', 'actual'));
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_items_sale_shipping_source') THEN
              ALTER TABLE items
                  ADD CONSTRAINT chk_items_sale_shipping_source
                  CHECK (sale_shipping_source IS NULL OR sale_shipping_source IN ('estimated', 'actual'));
          END IF;
      END $$;
    `);
    await queryRunner.query(`
      ALTER TABLE detected_ebay_sales
          ADD COLUMN IF NOT EXISTS marketplace_fee_eur NUMERIC(10, 2);
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS item_sales (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
          item_id UUID NOT NULL REFERENCES items (id) ON DELETE CASCADE,
          proceeds_eur NUMERIC(10, 2) NOT NULL,
          fee_eur NUMERIC(10, 2) NOT NULL,
          fee_source TEXT NOT NULL,
          shipping_eur NUMERIC(10, 2) NOT NULL,
          shipping_source TEXT NOT NULL,
          buyer_shipping_eur NUMERIC(10, 2),
          purchase_price_eur NUMERIC(10, 2),
          net_profit_eur NUMERIC(10, 2),
          portal TEXT NOT NULL,
          payment_method TEXT,
          sale_date DATE,
          buyer TEXT,
          notes TEXT,
          sold_at TIMESTAMPTZ,
          restocked BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT chk_item_sales_fee_source CHECK (fee_source IN ('estimated', 'actual')),
          CONSTRAINT chk_item_sales_shipping_source CHECK (shipping_source IN ('estimated', 'actual'))
      );
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_item_sales_open_item
          ON item_sales (item_id) WHERE restocked = FALSE;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_item_sales_user_date
          ON item_sales (user_id, sale_date);
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS sale_refunds (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          sale_id UUID NOT NULL REFERENCES item_sales (id) ON DELETE CASCADE,
          user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
          item_id UUID NOT NULL REFERENCES items (id) ON DELETE CASCADE,
          kind TEXT NOT NULL,
          refunded_on DATE NOT NULL,
          amount_eur NUMERIC(10, 2) NOT NULL,
          fee_refund_eur NUMERIC(10, 2),
          note TEXT,
          restock BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          CONSTRAINT chk_sale_refunds_kind CHECK (kind IN ('full', 'partial')),
          CONSTRAINT chk_sale_refunds_amount CHECK (amount_eur >= 0),
          CONSTRAINT chk_sale_refunds_fee CHECK (fee_refund_eur IS NULL OR fee_refund_eur >= 0)
      );
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_sale_refunds_sale
          ON sale_refunds (sale_id);
    `);
    await queryRunner.query(`
      UPDATE items
      SET sale_fee_source = 'estimated'
      WHERE sale_fee_eur IS NOT NULL
        AND sale_fee_source IS NULL;
    `);
    await queryRunner.query(`
      UPDATE items
      SET sale_shipping_source = 'estimated'
      WHERE sale_shipping_eur IS NOT NULL
        AND sale_shipping_source IS NULL;
    `);
    await queryRunner.query(`
      INSERT INTO item_sales (
          user_id, item_id, proceeds_eur, fee_eur, fee_source,
          shipping_eur, shipping_source, buyer_shipping_eur,
          purchase_price_eur, net_profit_eur, portal, payment_method,
          sale_date, buyer, notes, sold_at, restocked
      )
      SELECT
          i.user_id,
          i.id,
          i.sale_proceeds_eur,
          COALESCE(i.sale_fee_eur, 0),
          'estimated',
          COALESCE(i.sale_shipping_eur, 0),
          'estimated',
          NULL,
          i.sale_purchase_price_eur,
          i.sale_net_profit_eur,
          COALESCE(NULLIF(btrim(i.sale_portal), ''), 'Sonstiges'),
          i.sale_payment_method,
          i.sale_date,
          i.sale_buyer,
          i.sale_notes,
          i.sold_at,
          FALSE
      FROM items i
      WHERE i.sale_proceeds_eur IS NOT NULL
        AND NOT EXISTS (
            SELECT 1 FROM item_sales s
            WHERE s.item_id = i.id AND s.restocked = FALSE
        );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS sale_refunds;`);
    await queryRunner.query(`DROP TABLE IF EXISTS item_sales;`);
    await queryRunner.query(`ALTER TABLE detected_ebay_sales DROP COLUMN IF EXISTS marketplace_fee_eur;`);
    await queryRunner.query(`ALTER TABLE items DROP CONSTRAINT IF EXISTS chk_items_sale_shipping_source;`);
    await queryRunner.query(`ALTER TABLE items DROP CONSTRAINT IF EXISTS chk_items_sale_fee_source;`);
    await queryRunner.query(`
      ALTER TABLE items
          DROP COLUMN IF EXISTS sale_buyer_shipping_eur,
          DROP COLUMN IF EXISTS sale_shipping_source,
          DROP COLUMN IF EXISTS sale_fee_source;
    `);
  }
}
