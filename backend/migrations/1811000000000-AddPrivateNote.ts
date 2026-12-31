import { MigrationInterface, QueryRunner } from 'typeorm';

/** Eigene Notiz am Artikel. Nur intern, erscheint in keiner Anzeige. */
export class AddPrivateNote1811000000000 implements MigrationInterface {
  name = 'AddPrivateNote1811000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE items ADD COLUMN private_note TEXT;`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE items DROP COLUMN IF EXISTS private_note;`);
  }
}
