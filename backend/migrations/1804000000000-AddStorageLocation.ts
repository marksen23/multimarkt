import { MigrationInterface, QueryRunner } from 'typeorm';

/** Lagerort am Artikel: freier Text wie „Regal 2, Kiste B“. */
export class AddStorageLocation1804000000000 implements MigrationInterface {
  name = 'AddStorageLocation1804000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE items
          ADD COLUMN IF NOT EXISTS storage_location TEXT;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE items
          DROP COLUMN IF EXISTS storage_location;
    `);
  }
}
