import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Revision item 11: reservations become the audit log "reservations_logs".
 * - statuses: pending, confirmed, declined, cancelled, expired
 *   (old "completed" rows become "confirmed"; if that would give a listing two
 *   confirmed rows, the older one becomes "cancelled")
 * - columns: note (<= 500), appointment_id, decided_by, decided_at,
 *   decision_note (<= 255), expires_at (created_at + 3 days)
 * - partial unique indexes: one pending request per client and listing,
 *   one confirmed reservation per listing
 * Existing rows are kept. No payment data exists or is added.
 */
export class RenameReservationsToReservationsLogs1796100240000
  implements MigrationInterface
{
  name = 'RenameReservationsToReservationsLogs1796100240000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "reservations" RENAME TO "reservations_logs";`);

    for (const name of [
      'CHK_reservations_notes_length',
      'CHK_reservations_confirmed_at',
      'CHK_reservations_cancelled_at',
      'CHK_reservations_completed_at',
    ]) {
      await queryRunner.query(
        `ALTER TABLE "reservations_logs" DROP CONSTRAINT IF EXISTS "${name}";`,
      );
    }
    for (const name of [
      'UQ_reservations_one_confirmed_per_property',
      'UQ_reservations_one_active_per_client_property',
      'IDX_reservations_client_id_created_at',
      'IDX_reservations_property_id_created_at',
    ]) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${name}";`);
    }

    await queryRunner.query(`
      ALTER TABLE "reservations_logs"
        RENAME CONSTRAINT "FK_reservations_property_id" TO "FK_reservations_logs_property_id";
    `);
    await queryRunner.query(`
      ALTER TABLE "reservations_logs"
        RENAME CONSTRAINT "FK_reservations_client_id" TO "FK_reservations_logs_client_id";
    `);

    await queryRunner.query(`
      ALTER TABLE "reservations_logs"
        ADD COLUMN "appointment_id" BIGINT,
        ADD COLUMN "note" VARCHAR(500),
        ADD COLUMN "decided_by" BIGINT,
        ADD COLUMN "decided_at" TIMESTAMPTZ,
        ADD COLUMN "decision_note" VARCHAR(255),
        ADD COLUMN "expires_at" TIMESTAMPTZ;
    `);

    // A completed row whose listing already has a confirmed row, or a newer
    // completed row, cannot also become confirmed.
    await queryRunner.query(`
      UPDATE "reservations_logs" r
         SET "status" = 'cancelled',
             "cancelled_at" = COALESCE(r."cancelled_at", r."updated_at"),
             "cancel_reason" = COALESCE(r."cancel_reason", 'Superseded during migration')
       WHERE r."status" = 'completed'
         AND EXISTS (
           SELECT 1 FROM "reservations_logs" o
            WHERE o."property_id" = r."property_id"
              AND o."id" <> r."id"
              AND (o."status" = 'confirmed'
                   OR (o."status" = 'completed' AND o."created_at" > r."created_at"))
         );
    `);

    await queryRunner.query(`
      UPDATE "reservations_logs" r
         SET "note" = left(r."notes", 500),
             "decision_note" = left(r."cancel_reason", 255),
             "expires_at" = r."created_at" + interval '3 days',
             "decided_at" = CASE
               WHEN r."status" IN ('confirmed', 'completed')
                 THEN COALESCE(r."confirmed_at", r."completed_at", r."updated_at")
               ELSE NULL END,
             "decided_by" = CASE
               WHEN r."status" IN ('confirmed', 'completed')
                 THEN (SELECT p."agent_id" FROM "properties" p WHERE p."id" = r."property_id")
               ELSE NULL END;
    `);

    await queryRunner.query(`
      CREATE TYPE "reservation_status_v2" AS ENUM ('pending', 'confirmed', 'declined', 'cancelled', 'expired');
    `);
    await queryRunner.query(`
      ALTER TABLE "reservations_logs" ALTER COLUMN "status" DROP DEFAULT;
    `);
    await queryRunner.query(`
      ALTER TABLE "reservations_logs"
        ALTER COLUMN "status" TYPE "reservation_status_v2"
        USING (CASE WHEN "status"::text = 'completed' THEN 'confirmed' ELSE "status"::text END)::"reservation_status_v2";
    `);
    await queryRunner.query(`DROP TYPE "reservation_status";`);
    await queryRunner.query(`ALTER TYPE "reservation_status_v2" RENAME TO "reservation_status";`);

    await queryRunner.query(`
      ALTER TABLE "reservations_logs"
        DROP COLUMN "notes",
        DROP COLUMN "confirmed_at",
        DROP COLUMN "cancelled_at",
        DROP COLUMN "completed_at",
        DROP COLUMN "cancel_reason",
        ALTER COLUMN "status" SET DEFAULT 'pending',
        ALTER COLUMN "expires_at" SET NOT NULL,
        ADD CONSTRAINT "FK_reservations_logs_appointment_id" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "FK_reservations_logs_decided_by" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "CHK_reservations_logs_decision" CHECK (
          "status" NOT IN ('confirmed', 'declined')
          OR ("decided_by" IS NOT NULL AND "decided_at" IS NOT NULL)
        );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_reservations_logs_one_pending_per_client_property"
        ON "reservations_logs" ("client_id", "property_id")
        WHERE "status" = 'pending';
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_reservations_logs_one_confirmed_per_property"
        ON "reservations_logs" ("property_id")
        WHERE "status" = 'confirmed';
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_reservations_logs_client_id_created_at" ON "reservations_logs" ("client_id", "created_at");
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_reservations_logs_property_id_status" ON "reservations_logs" ("property_id", "status");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const name of [
      'IDX_reservations_logs_property_id_status',
      'IDX_reservations_logs_client_id_created_at',
      'UQ_reservations_logs_one_confirmed_per_property',
      'UQ_reservations_logs_one_pending_per_client_property',
    ]) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${name}";`);
    }

    await queryRunner.query(`
      ALTER TABLE "reservations_logs"
        DROP CONSTRAINT IF EXISTS "CHK_reservations_logs_decision",
        DROP CONSTRAINT IF EXISTS "FK_reservations_logs_decided_by",
        DROP CONSTRAINT IF EXISTS "FK_reservations_logs_appointment_id",
        ADD COLUMN "notes" TEXT,
        ADD COLUMN "confirmed_at" TIMESTAMPTZ,
        ADD COLUMN "cancelled_at" TIMESTAMPTZ,
        ADD COLUMN "completed_at" TIMESTAMPTZ,
        ADD COLUMN "cancel_reason" VARCHAR(255);
    `);

    await queryRunner.query(`
      UPDATE "reservations_logs"
         SET "notes" = "note",
             "cancel_reason" = "decision_note",
             "confirmed_at" = CASE WHEN "status" = 'confirmed' THEN COALESCE("decided_at", "updated_at") END,
             "cancelled_at" = CASE WHEN "status" IN ('declined', 'cancelled', 'expired') THEN "updated_at" END;
    `);

    await queryRunner.query(`
      CREATE TYPE "reservation_status_v1" AS ENUM ('pending', 'confirmed', 'cancelled', 'completed');
    `);
    await queryRunner.query(`ALTER TABLE "reservations_logs" ALTER COLUMN "status" DROP DEFAULT;`);
    await queryRunner.query(`
      ALTER TABLE "reservations_logs"
        ALTER COLUMN "status" TYPE "reservation_status_v1"
        USING (CASE WHEN "status"::text IN ('declined', 'expired') THEN 'cancelled' ELSE "status"::text END)::"reservation_status_v1";
    `);
    await queryRunner.query(`DROP TYPE "reservation_status";`);
    await queryRunner.query(`ALTER TYPE "reservation_status_v1" RENAME TO "reservation_status";`);

    await queryRunner.query(`
      ALTER TABLE "reservations_logs"
        DROP COLUMN "expires_at",
        DROP COLUMN "decision_note",
        DROP COLUMN "decided_at",
        DROP COLUMN "decided_by",
        DROP COLUMN "note",
        DROP COLUMN "appointment_id",
        ALTER COLUMN "status" SET DEFAULT 'pending';
    `);
    await queryRunner.query(`
      ALTER TABLE "reservations_logs"
        RENAME CONSTRAINT "FK_reservations_logs_property_id" TO "FK_reservations_property_id";
    `);
    await queryRunner.query(`
      ALTER TABLE "reservations_logs"
        RENAME CONSTRAINT "FK_reservations_logs_client_id" TO "FK_reservations_client_id";
    `);
    await queryRunner.query(`ALTER TABLE "reservations_logs" RENAME TO "reservations";`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_reservations_one_confirmed_per_property"
        ON "reservations" ("property_id") WHERE "status" = 'confirmed';
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_reservations_one_active_per_client_property"
        ON "reservations" ("client_id", "property_id") WHERE "status" IN ('pending', 'confirmed');
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_reservations_client_id_created_at" ON "reservations" ("client_id", "created_at");
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_reservations_property_id_created_at" ON "reservations" ("property_id", "created_at");
    `);
  }
}
