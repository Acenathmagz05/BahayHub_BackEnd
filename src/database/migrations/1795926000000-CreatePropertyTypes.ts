import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePropertyTypes1795926000000 implements MigrationInterface {
  name = 'CreatePropertyTypes1795926000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "property_types" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "name" VARCHAR(50) NOT NULL,
        CONSTRAINT "UQ_property_types_name" UNIQUE ("name")
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "property_types";
    `);
  }
}
