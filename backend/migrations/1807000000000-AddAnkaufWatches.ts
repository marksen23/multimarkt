import { MigrationInterface, QueryRunner } from 'typeorm';

/** Suchaufträge im Ankauf und die Anzeigen, die sie gefunden haben. */
export class AddAnkaufWatches1807000000000 implements MigrationInterface {
  name = 'AddAnkaufWatches1807000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ankauf_watches (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          keywords TEXT NOT NULL,
          min_price_eur NUMERIC(10, 2),
          max_price_eur NUMERIC(10, 2) NOT NULL,
          last_checked_at TIMESTAMPTZ,
          last_error TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_ankauf_watches_user_keywords ON ankauf_watches(user_id, lower(keywords));`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ankauf_watch_offers (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          watch_id UUID NOT NULL REFERENCES ankauf_watches(id) ON DELETE CASCADE,
          listing_id TEXT NOT NULL,
          title TEXT NOT NULL,
          price_eur NUMERIC(10, 2) NOT NULL,
          shipping_known BOOLEAN NOT NULL,
          url TEXT,
          condition TEXT,
          last_seen_at TIMESTAMPTZ NOT NULL,
          announced_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE (watch_id, listing_id)
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS ankauf_watch_offers;`);
    await queryRunner.query(`DROP TABLE IF EXISTS ankauf_watches;`);
  }
}
