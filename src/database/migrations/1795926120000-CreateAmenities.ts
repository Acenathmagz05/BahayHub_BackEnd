import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAmenities1795926120000 implements MigrationInterface {
  name = 'CreateAmenities1795926120000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "amenities" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "name" VARCHAR(50) NOT NULL,
        "icon" VARCHAR(50),
        CONSTRAINT "UQ_amenities_name" UNIQUE ("name")
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "amenities";
    `);
  }
}
