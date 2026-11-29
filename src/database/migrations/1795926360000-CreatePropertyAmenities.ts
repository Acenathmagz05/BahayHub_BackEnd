import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePropertyAmenities1795926360000 implements MigrationInterface {
  name = 'CreatePropertyAmenities1795926360000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "property_amenities" (
        "property_id" BIGINT NOT NULL,
        "amenity_id" BIGINT NOT NULL,
        CONSTRAINT "PK_property_amenities" PRIMARY KEY ("property_id", "amenity_id"),
        CONSTRAINT "FK_property_amenities_property_id" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_property_amenities_amenity_id" FOREIGN KEY ("amenity_id") REFERENCES "amenities"("id") ON DELETE CASCADE
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "property_amenities";
    `);
  }
}
