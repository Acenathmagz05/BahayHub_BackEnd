import { MigrationInterface, QueryRunner } from 'typeorm';

/** New Developments page: projects with one address each (revision item 5). */
export class CreateDevelopments1796100120000 implements MigrationInterface {
  name = 'CreateDevelopments1796100120000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "turnover_stage" AS ENUM ('pre_selling', 'ready_for_occupancy', 'resale');
    `);

    await queryRunner.query(`
      CREATE TABLE "developments" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "slug" VARCHAR(160) NOT NULL,
        "name" VARCHAR(150) NOT NULL,
        "developer_name" VARCHAR(150) NOT NULL,
        "project_type" VARCHAR(60) NOT NULL,
        "stage" "turnover_stage" NOT NULL,
        "price_from" NUMERIC(14,2),
        "units_total" INTEGER NOT NULL,
        "phase_label" VARCHAR(50),
        "completion_label" VARCHAR(30),
        "highlights" VARCHAR(500),
        "description" VARCHAR(1000),
        "image_url" VARCHAR(500),
        "featured" BOOLEAN NOT NULL DEFAULT false,
        "address_id" BIGINT NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_developments_slug" UNIQUE ("slug"),
        CONSTRAINT "UQ_developments_name" UNIQUE ("name"),
        CONSTRAINT "UQ_developments_address_id" UNIQUE ("address_id"),
        CONSTRAINT "FK_developments_address_id" FOREIGN KEY ("address_id") REFERENCES "addresses"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_developments_stage" CHECK ("stage" <> 'resale'),
        CONSTRAINT "CHK_developments_price_from" CHECK ("price_from" IS NULL OR "price_from" > 0),
        CONSTRAINT "CHK_developments_units_total" CHECK ("units_total" > 0)
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "developments";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "turnover_stage";`);
  }
}
