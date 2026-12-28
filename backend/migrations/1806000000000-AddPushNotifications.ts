import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mitteilungen aufs Handy. `push_subscriptions` hält je Gerät die Adresse
 * beim Push-Dienst des Browsers, `push_notices` merkt sich, was schon
 * gemeldet wurde. Beide hängen am Nutzer und gehen mit ihm.
 */
export class AddPushNotifications1806000000000 implements MigrationInterface {
  name = 'AddPushNotifications1806000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          endpoint TEXT NOT NULL UNIQUE,
          p256dh TEXT NOT NULL,
          auth TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id);`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS push_notices (
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          notice_key TEXT NOT NULL,
          sent_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (user_id, notice_key)
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS push_notices;`);
    await queryRunner.query(`DROP TABLE IF EXISTS push_subscriptions;`);
  }
}
