import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Property types use the front-end labels and gain a stable key
 * (house-lot, condominium, townhouse, commercial) that the front-end filters by.
 * Addresses gain "locality", the display location the front-end shows and
 * filters by (for example "Baan Riverside" or "J.C. Aquino Avenue").
 */
export class AlignPropertyTypesAndAddresses1796100060000
  implements MigrationInterface
{
  name = 'AlignPropertyTypesAndAddresses1796100060000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "property_types" ADD COLUMN "key" VARCHAR(30);
    `);

    const renames: Array<[string, string, string]> = [
      ['House and Lot', 'House & Lot', 'house-lot'],
      ['Condominium', 'Condominium Suite', 'condominium'],
      ['Townhouse', 'Townhouse / Duplex', 'townhouse'],
      ['Commercial', 'Commercial / Office', 'commercial'],
      ['Vacant Lot', 'Vacant Lot', 'vacant-lot'],
      ['Apartment', 'Apartment', 'apartment'],
    ];

    for (const [oldName, newName, key] of renames) {
      await queryRunner.query(
        `UPDATE "property_types" SET "name" = $2, "key" = $3
          WHERE "name" = $1
            AND NOT EXISTS (SELECT 1 FROM "property_types" WHERE "name" = $2 AND "name" <> $1)`,
        [oldName, newName, key],
      );
      await queryRunner.query(
        `UPDATE "property_types" SET "key" = $2 WHERE "name" = $1 AND "key" IS NULL`,
        [newName, key],
      );
    }

    await queryRunner.query(`
      UPDATE "property_types"
         SET "key" = trim(both '-' from regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g'))
       WHERE "key" IS NULL;
    `);

    await queryRunner.query(`
      ALTER TABLE "property_types"
        ADD CONSTRAINT "UQ_property_types_key" UNIQUE ("key");
    `);

    await queryRunner.query(`
      ALTER TABLE "addresses" ADD COLUMN "locality" VARCHAR(100);
    `);

    await queryRunner.query(`
      UPDATE "addresses"
         SET "locality" = regexp_replace("barangay", '\\s+Pob\\.$', '')
       WHERE "locality" IS NULL AND "barangay" IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_addresses_locality" ON "addresses" ("locality");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_addresses_locality";`);
    await queryRunner.query(
      `ALTER TABLE "addresses" DROP COLUMN IF EXISTS "locality";`,
    );
    await queryRunner.query(`
      ALTER TABLE "property_types" DROP CONSTRAINT IF EXISTS "UQ_property_types_key";
    `);
    await queryRunner.query(
      `ALTER TABLE "property_types" DROP COLUMN IF EXISTS "key";`,
    );
  }
}
