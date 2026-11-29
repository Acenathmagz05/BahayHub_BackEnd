import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAddresses1795926060000 implements MigrationInterface {
  name = 'CreateAddresses1795926060000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "addresses" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "street" VARCHAR(255) NOT NULL,
        "barangay" VARCHAR(100),
        "city" VARCHAR(100) NOT NULL DEFAULT 'Butuan City',
        "province" VARCHAR(100) NOT NULL DEFAULT 'Agusan del Norte',
        "postal_code" VARCHAR(20) NOT NULL DEFAULT '8600',
        "country" VARCHAR(100) NOT NULL DEFAULT 'Philippines'
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_addresses_barangay" ON "addresses" ("barangay");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_addresses_barangay";
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS "addresses";
    `);
  }
}
