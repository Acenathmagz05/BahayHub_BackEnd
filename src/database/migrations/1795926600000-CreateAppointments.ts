import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAppointments1795926600000 implements MigrationInterface {
  name = 'CreateAppointments1795926600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "appointments" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "property_id" BIGINT NOT NULL,
        "client_id" BIGINT NOT NULL,
        "status_id" BIGINT NOT NULL DEFAULT 1,
        "scheduled_at" TIMESTAMPTZ NOT NULL,
        "notes" TEXT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_appointments_property_id" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_appointments_client_id" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_appointments_status_id" FOREIGN KEY ("status_id") REFERENCES "appointment_status"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_appointments_scheduled_at_30min" CHECK (
          EXTRACT(MINUTE FROM "scheduled_at" AT TIME ZONE 'UTC') IN (0, 30)
          AND EXTRACT(SECOND FROM "scheduled_at" AT TIME ZONE 'UTC') = 0
        ),
        CONSTRAINT "CHK_appointments_notes_length" CHECK ("notes" IS NULL OR char_length("notes") <= 1000)
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_appointments_active_slot"
        ON "appointments" ("property_id", "scheduled_at")
        WHERE "status_id" IN (1, 2);
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_appointments_client_id" ON "appointments" ("client_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_appointments_client_id";
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_appointments_active_slot";
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS "appointments";
    `);
  }
}
