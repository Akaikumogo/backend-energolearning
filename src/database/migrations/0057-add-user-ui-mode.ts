import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserUiMode1759900000000 implements MigrationInterface {
  name = 'AddUserUiMode1759900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "ui_mode" text NOT NULL DEFAULT 'classic'
    `);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_ui_mode'
        ) THEN
          ALTER TABLE "users"
          ADD CONSTRAINT "chk_users_ui_mode"
          CHECK ("ui_mode" IN ('classic', 'hero'));
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "chk_users_ui_mode"
    `);
    await queryRunner.query(`
      ALTER TABLE "users" DROP COLUMN IF EXISTS "ui_mode"
    `);
  }
}
