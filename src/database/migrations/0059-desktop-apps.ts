import { MigrationInterface, QueryRunner } from 'typeorm';

export class DesktopApps1760100000000 implements MigrationInterface {
  name = 'DesktopApps1760100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "desktop_apps" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "slug" text NOT NULL,
        "name" text NOT NULL,
        "description" text NULL,
        "current_version" text NULL,
        "release_notes" text NULL,
        "installer_url" text NULL,
        "installer_file_name" text NULL,
        "installer_size" bigint NULL,
        "sha512" text NULL,
        "blockmap_url" text NULL,
        "published_at" timestamptz NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_desktop_apps_slug" UNIQUE ("slug"),
        CONSTRAINT "chk_desktop_apps_slug" CHECK (
          "slug" IN ('exam-desktop', 'support', 'energoidagent')
        )
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "desktop_app_releases" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "slug" text NOT NULL,
        "version" text NOT NULL,
        "release_notes" text NULL,
        "installer_url" text NOT NULL,
        "installer_file_name" text NOT NULL,
        "installer_size" bigint NOT NULL,
        "sha512" text NOT NULL,
        "blockmap_url" text NULL,
        "published_by" uuid NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "chk_desktop_app_releases_slug" CHECK (
          "slug" IN ('exam-desktop', 'support', 'energoidagent')
        ),
        CONSTRAINT "uq_desktop_app_releases_slug_version" UNIQUE ("slug", "version")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_desktop_app_releases_slug"
      ON "desktop_app_releases" ("slug")
    `);

    await queryRunner.query(`
      INSERT INTO "desktop_apps" ("slug", "name", "description")
      VALUES
        (
          'exam-desktop',
          'ElektroLearn Imtihon',
          'Attestatsiya imtihoni (proctor) desktop ilovasi'
        ),
        (
          'support',
          'Filial Support',
          'Filial support desktop ilovasi'
        ),
        (
          'energoidagent',
          'Energo ID Agent',
          'Energo ID Windows agent'
        )
      ON CONFLICT ("slug") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "desktop_app_releases"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "desktop_apps"`);
  }
}
