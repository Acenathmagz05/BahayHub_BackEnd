import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProperties1795926240000 implements MigrationInterface {
  name = 'CreateProperties1795926240000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "listing_type" AS ENUM ('sale', 'rent');
    `);

    await queryRunner.query(`
      CREATE TYPE "property_status" AS ENUM ('available', 'reserved', 'sold', 'rented');
    `);

    await queryRunner.query(`
      CREATE TABLE "properties" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "agent_id" BIGINT NOT NULL,
        "type_id" BIGINT NOT NULL,
        "address_id" BIGINT NOT NULL,
        "title" VARCHAR(150) NOT NULL,
        "description" TEXT NOT NULL,
        "price" NUMERIC(14, 2) NOT NULL,
        "reservation_fee" NUMERIC(14, 2),
        "listing_type" "listing_type" NOT NULL,
        "status" "property_status" NOT NULL DEFAULT 'available',
        "is_new_development" BOOLEAN NOT NULL DEFAULT false,
        "bedrooms" INTEGER NOT NULL DEFAULT 0,
        "bathrooms" INTEGER NOT NULL DEFAULT 0,
        "floor_area_sqm" NUMERIC(10, 2),
        "lot_area_sqm" NUMERIC(10, 2),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMPTZ,
        CONSTRAINT "UQ_properties_address_id" UNIQUE ("address_id"),
        CONSTRAINT "FK_properties_agent_id" FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_properties_type_id" FOREIGN KEY ("type_id") REFERENCES "property_types"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_properties_address_id" FOREIGN KEY ("address_id") REFERENCES "addresses"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_properties_price_positive" CHECK ("price" > 0),
        CONSTRAINT "CHK_properties_reservation_fee" CHECK ("reservation_fee" IS NULL OR ("reservation_fee" > 0 AND "reservation_fee" <= "price")),
        CONSTRAINT "CHK_properties_bedrooms_range" CHECK ("bedrooms" BETWEEN 0 AND 50),
        CONSTRAINT "CHK_properties_bathrooms_range" CHECK ("bathrooms" BETWEEN 0 AND 50),
        CONSTRAINT "CHK_properties_floor_area_positive" CHECK ("floor_area_sqm" IS NULL OR "floor_area_sqm" > 0),
        CONSTRAINT "CHK_properties_lot_area_positive" CHECK ("lot_area_sqm" IS NULL OR "lot_area_sqm" > 0)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_properties_listing_type_status_price" ON "properties" ("listing_type", "status", "price");
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_properties_type_id" ON "properties" ("type_id");
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_properties_agent_id" ON "properties" ("agent_id");
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_properties_search_tsv" ON "properties" USING GIN (to_tsvector('english', coalesce("title", '') || ' ' || coalesce("description", '')));
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_properties_search_tsv";
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_properties_agent_id";
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_properties_type_id";
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_properties_listing_type_status_price";
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS "properties";
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS "property_status";
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS "listing_type";
    `);
  }
}
