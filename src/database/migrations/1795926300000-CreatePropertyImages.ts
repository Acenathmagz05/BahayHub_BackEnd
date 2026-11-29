import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePropertyImages1795926300000 implements MigrationInterface {
  name = 'CreatePropertyImages1795926300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "property_images" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "property_id" BIGINT NOT NULL,
        "image_url" VARCHAR(500) NOT NULL,
        "caption" VARCHAR(150),
        "is_primary" BOOLEAN NOT NULL DEFAULT false,
        "sort_order" INTEGER NOT NULL DEFAULT 0,
        CONSTRAINT "FK_property_images_property_id" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_property_images_primary_per_property"
        ON "property_images" ("property_id")
        WHERE "is_primary" = true;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_property_images_primary_per_property";
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS "property_images";
    `);
  }
}
