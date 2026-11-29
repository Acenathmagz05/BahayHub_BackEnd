import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateReservations1795926660000 implements MigrationInterface {
  name = 'CreateReservations1795926660000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "reservation_status" AS ENUM ('pending', 'confirmed', 'cancelled', 'completed');
    `);

    await queryRunner.query(`
      CREATE TABLE "reservations" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "property_id" BIGINT NOT NULL,
        "client_id" BIGINT NOT NULL,
        "status" "reservation_status" NOT NULL DEFAULT 'pending',
        "notes" TEXT,
        "confirmed_at" TIMESTAMPTZ,
        "cancelled_at" TIMESTAMPTZ,
        "completed_at" TIMESTAMPTZ,
        "cancel_reason" VARCHAR(255),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_reservations_property_id" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_reservations_client_id" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_reservations_notes_length" CHECK ("notes" IS NULL OR char_length("notes") <= 1000),
        CONSTRAINT "CHK_reservations_confirmed_at" CHECK ("status" <> 'confirmed' OR "confirmed_at" IS NOT NULL),
        CONSTRAINT "CHK_reservations_cancelled_at" CHECK ("status" <> 'cancelled' OR "cancelled_at" IS NOT NULL),
        CONSTRAINT "CHK_reservations_completed_at" CHECK ("status" <> 'completed' OR "completed_at" IS NOT NULL)
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_reservations_one_confirmed_per_property"
        ON "reservations" ("property_id")
        WHERE "status" = 'confirmed';
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_reservations_one_active_per_client_property"
        ON "reservations" ("client_id", "property_id")
        WHERE "status" IN ('pending', 'confirmed');
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_reservations_client_id_created_at" ON "reservations" ("client_id", "created_at");
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_reservations_property_id_created_at" ON "reservations" ("property_id", "created_at");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_reservations_property_id_created_at";
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_reservations_client_id_created_at";
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_reservations_one_active_per_client_property";
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_reservations_one_confirmed_per_property";
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS "reservations";
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS "reservation_status";
    `);
  }
}
