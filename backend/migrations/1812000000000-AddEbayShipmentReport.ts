import { MigrationInterface, QueryRunner } from 'typeorm';

/** Hält fest, welche Sendungsnummer die App für eine eBay-Position gemeldet hat. */
export class AddEbayShipmentReport1812000000000 implements MigrationInterface {
  name = 'AddEbayShipmentReport1812000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE detected_ebay_sales
          ADD COLUMN IF NOT EXISTS shipment_reported_at TIMESTAMPTZ,
          ADD COLUMN IF NOT EXISTS shipment_tracking_number TEXT,
          ADD COLUMN IF NOT EXISTS shipment_carrier TEXT;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE detected_ebay_sales
          DROP COLUMN IF EXISTS shipment_carrier,
          DROP COLUMN IF EXISTS shipment_tracking_number,
          DROP COLUMN IF EXISTS shipment_reported_at;
    `);
  }
}
