import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Serienerfassung und Listing-Vorlagen.
 * Spalten und Tabelle sind idempotent (IF NOT EXISTS). Der Artikelstatus
 * bleibt in der State-Machine; analysis_status beschreibt nur den Job.
 */
export class AddBatchCaptureAndTemplates1803000000000 implements MigrationInterface {
  name = 'AddBatchCaptureAndTemplates1803000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE items
          ADD COLUMN IF NOT EXISTS analysis_status TEXT,
          ADD COLUMN IF NOT EXISTS analysis_error TEXT,
          ADD COLUMN IF NOT EXISTS analysis_hint TEXT,
          ADD COLUMN IF NOT EXISTS pickup_note TEXT,
          ADD COLUMN IF NOT EXISTS return_policy_text TEXT,
          ADD COLUMN IF NOT EXISTS payment_method_note TEXT,
          ADD COLUMN IF NOT EXISTS shipping_cost_eur NUMERIC(10, 2),
          ADD COLUMN IF NOT EXISTS package_size TEXT,
          ADD COLUMN IF NOT EXISTS listing_template_id UUID,
          ADD COLUMN IF NOT EXISTS listing_fields_manual JSONB NOT NULL DEFAULT '[]'::jsonb;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS listing_templates (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          category_filter TEXT,
          delivery_mode TEXT NOT NULL DEFAULT 'both',
          weight_grams INT,
          length_cm NUMERIC(6, 1),
          width_cm NUMERIC(6, 1),
          height_cm NUMERIC(6, 1),
          logistics_bulky BOOLEAN NOT NULL DEFAULT FALSE,
          shipping_cost_eur NUMERIC(10, 2),
          package_size TEXT,
          pickup_note TEXT,
          return_policy_text TEXT,
          payment_method_note TEXT,
          is_default BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS listing_templates_user_id_idx
          ON listing_templates (user_id);
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS listing_templates_default_scope_idx
          ON listing_templates (user_id, COALESCE(category_filter, ''))
          WHERE is_default;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS items_analysis_status_idx
          ON items (user_id, analysis_status)
          WHERE analysis_status IS NOT NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS items_analysis_status_idx;`);
    await queryRunner.query(`DROP INDEX IF EXISTS listing_templates_default_scope_idx;`);
    await queryRunner.query(`DROP INDEX IF EXISTS listing_templates_user_id_idx;`);
    await queryRunner.query(`DROP TABLE IF EXISTS listing_templates;`);
    await queryRunner.query(`
      ALTER TABLE items
          DROP COLUMN IF EXISTS listing_fields_manual,
          DROP COLUMN IF EXISTS listing_template_id,
          DROP COLUMN IF EXISTS package_size,
          DROP COLUMN IF EXISTS shipping_cost_eur,
          DROP COLUMN IF EXISTS payment_method_note,
          DROP COLUMN IF EXISTS return_policy_text,
          DROP COLUMN IF EXISTS pickup_note,
          DROP COLUMN IF EXISTS analysis_hint,
          DROP COLUMN IF EXISTS analysis_error,
          DROP COLUMN IF EXISTS analysis_status;
    `);
  }
}
