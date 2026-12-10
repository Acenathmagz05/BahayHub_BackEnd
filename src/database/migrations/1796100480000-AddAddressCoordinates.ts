import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Optional map coordinates for a listing's address (map view by barangay).
 * Both are set together or both left empty.
 */
export class AddAddressCoordinates1796100480000 implements MigrationInterface {
  name = 'AddAddressCoordinates1796100480000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "addresses"
        ADD COLUMN "latitude" NUMERIC(9,6),
        ADD COLUMN "longitude" NUMERIC(9,6),
        ADD CONSTRAINT "CHK_addresses_coordinates" CHECK (
          ("latitude" IS NULL AND "longitude" IS NULL)
          OR ("latitude" IS NOT NULL AND "longitude" IS NOT NULL
              AND "latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)
        );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "addresses"
        DROP CONSTRAINT IF EXISTS "CHK_addresses_coordinates",
        DROP COLUMN IF EXISTS "longitude",
        DROP COLUMN IF EXISTS "latitude";
    `);
  }
}
