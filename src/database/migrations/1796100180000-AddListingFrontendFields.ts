import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Listing fields the front-end cards and filters need (revision items 3, 17, 28),
 * plus the listing review step:
 * slug, development_id, turnover_stage, hoa_dues_per_sqm, tagline, badge,
 * moderation_status / moderation_note / reviewed_by / reviewed_at, view_count.
 */
export class AddListingFrontendFields1796100180000 implements MigrationInterface {
  name = 'AddListingFrontendFields1796100180000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "listing_moderation_status" AS ENUM
        ('draft', 'awaiting_review', 'published', 'needs_revision', 'rejected');
    `);

    await queryRunner.query(`
      ALTER TABLE "properties"
        ADD COLUMN "slug" VARCHAR(160),
        ADD COLUMN "development_id" BIGINT,
        ADD COLUMN "turnover_stage" "turnover_stage",
        ADD COLUMN "hoa_dues_per_sqm" NUMERIC(8,2),
        ADD COLUMN "tagline" VARCHAR(60),
        ADD COLUMN "badge" VARCHAR(60),
        ADD COLUMN "moderation_status" "listing_moderation_status" NOT NULL DEFAULT 'published',
        ADD COLUMN "moderation_note" VARCHAR(500),
        ADD COLUMN "reviewed_by" BIGINT,
        ADD COLUMN "reviewed_at" TIMESTAMPTZ,
        ADD COLUMN "view_count" INTEGER NOT NULL DEFAULT 0,
        ADD CONSTRAINT "FK_properties_development_id" FOREIGN KEY ("development_id") REFERENCES "developments"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "FK_properties_reviewed_by" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL,
        ADD CONSTRAINT "CHK_properties_hoa_dues" CHECK ("hoa_dues_per_sqm" IS NULL OR "hoa_dues_per_sqm" >= 0),
        ADD CONSTRAINT "CHK_properties_view_count" CHECK ("view_count" >= 0);
    `);

    // Half bathrooms ("1.5 Baths" on the front-end).
    await queryRunner.query(`
      ALTER TABLE "properties" ALTER COLUMN "bathrooms" TYPE NUMERIC(3,1);
    `);

    // slug and property_types.key stay nullable so raw inserts (tests,
    // scripts) still work; the API always fills them in.
    // Existing listings stay published. The default stays 'published' so raw
    // inserts (tests, scripts) keep working; the API always sets the status
    // explicitly (agent listings start as awaiting_review).

    await queryRunner.query(`
      UPDATE "properties"
         SET "slug" = trim(both '-' from regexp_replace(lower("title"), '[^a-z0-9]+', '-', 'g')) || '-' || "id"
       WHERE "slug" IS NULL;
    `);

    await queryRunner.query(`
      ALTER TABLE "properties"
        ADD CONSTRAINT "UQ_properties_slug" UNIQUE ("slug");
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_properties_turnover_stage_listing_type" ON "properties" ("turnover_stage", "listing_type");
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_properties_development_id" ON "properties" ("development_id");
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_properties_moderation_status" ON "properties" ("moderation_status");
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_properties_floor_area" ON "properties" ("floor_area_sqm");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_properties_floor_area";`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_properties_moderation_status";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_properties_development_id";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_properties_turnover_stage_listing_type";`,
    );
    await queryRunner.query(`
      ALTER TABLE "properties"
        DROP CONSTRAINT IF EXISTS "UQ_properties_slug",
        DROP CONSTRAINT IF EXISTS "CHK_properties_view_count",
        DROP CONSTRAINT IF EXISTS "CHK_properties_hoa_dues",
        DROP CONSTRAINT IF EXISTS "FK_properties_reviewed_by",
        DROP CONSTRAINT IF EXISTS "FK_properties_development_id",
        DROP COLUMN IF EXISTS "view_count",
        DROP COLUMN IF EXISTS "reviewed_at",
        DROP COLUMN IF EXISTS "reviewed_by",
        DROP COLUMN IF EXISTS "moderation_note",
        DROP COLUMN IF EXISTS "moderation_status",
        DROP COLUMN IF EXISTS "badge",
        DROP COLUMN IF EXISTS "tagline",
        DROP COLUMN IF EXISTS "hoa_dues_per_sqm",
        DROP COLUMN IF EXISTS "turnover_stage",
        DROP COLUMN IF EXISTS "development_id",
        DROP COLUMN IF EXISTS "slug";
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "listing_moderation_status";`);
    await queryRunner.query(`
      ALTER TABLE "properties" ALTER COLUMN "bathrooms" TYPE INTEGER USING ceil("bathrooms")::integer;
    `);
  }
}
