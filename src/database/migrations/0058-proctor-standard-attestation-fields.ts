import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Additive only: yangi ustunlar + soft unique index.
 * Mavjud standartlar / xonalar / natijalar o‘chirilmaydi.
 */
export class ProctorStandardAttestationFields1760000000000
  implements MigrationInterface
{
  name = 'ProctorStandardAttestationFields1760000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      ADD COLUMN IF NOT EXISTS "record_type_code" text NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      ADD COLUMN IF NOT EXISTS "auto_create_rooms" boolean NOT NULL DEFAULT false
    `);
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      ADD COLUMN IF NOT EXISTS "lead_days" integer NOT NULL DEFAULT 7
    `);
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      ADD COLUMN IF NOT EXISTS "window_hours" integer NOT NULL DEFAULT 2
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_proctor_standards_lead_days'
        ) THEN
          ALTER TABLE "proctor_standards"
          ADD CONSTRAINT "chk_proctor_standards_lead_days"
          CHECK ("lead_days" >= 0);
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_proctor_standards_window_hours'
        ) THEN
          ALTER TABLE "proctor_standards"
          ADD CONSTRAINT "chk_proctor_standards_window_hours"
          CHECK ("window_hours" >= 1);
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_proctor_standards_record_type'
        ) THEN
          ALTER TABLE "proctor_standards"
          ADD CONSTRAINT "chk_proctor_standards_record_type"
          CHECK (
            "record_type_code" IS NULL
            OR "record_type_code" IN (
              'TECHNICAL_OPERATION',
              'FIRE_SAFETY',
              'OCCUPATIONAL_SAFETY'
            )
          );
        END IF;
      END $$;
    `);

    // Bir aktiv standart = bir attestatsiya bo‘limi. NULL bo‘limlar cheklanmaydi.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_proctor_standards_active_record_type"
      ON "proctor_standards" ("record_type_code")
      WHERE "is_active" = true AND "record_type_code" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "uq_proctor_standards_active_record_type"
    `);
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      DROP CONSTRAINT IF EXISTS "chk_proctor_standards_record_type"
    `);
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      DROP CONSTRAINT IF EXISTS "chk_proctor_standards_window_hours"
    `);
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      DROP CONSTRAINT IF EXISTS "chk_proctor_standards_lead_days"
    `);
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      DROP COLUMN IF EXISTS "window_hours"
    `);
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      DROP COLUMN IF EXISTS "lead_days"
    `);
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      DROP COLUMN IF EXISTS "auto_create_rooms"
    `);
    await queryRunner.query(`
      ALTER TABLE "proctor_standards"
      DROP COLUMN IF EXISTS "record_type_code"
    `);
  }
}
