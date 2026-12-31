import { MigrationInterface, QueryRunner } from 'typeorm';

/** Reservierung am Artikel: für wen und bis zu welchem Tag. Beides oder nichts. */
export class AddReservation1810000000000 implements MigrationInterface {
  name = 'AddReservation1810000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE items
          ADD COLUMN reserved_for TEXT,
          ADD COLUMN reserved_until DATE,
          ADD CONSTRAINT chk_items_reservation
              CHECK ((reserved_for IS NULL) = (reserved_until IS NULL));
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE items
          DROP CONSTRAINT IF EXISTS chk_items_reservation,
          DROP COLUMN IF EXISTS reserved_until,
          DROP COLUMN IF EXISTS reserved_for;
    `);
  }
}
