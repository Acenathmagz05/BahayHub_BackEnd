import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Agent and admin workspace records (revision items 16, 17, 26, 27, 29):
 * offers, payment_records (display-only demo records, no money moves),
 * agent_reviews, activity_logs, and request routing on inquiries.
 * payment_records are kept separate from reservations_logs.
 */
export class CreateWorkspaceRecords1796100420000 implements MigrationInterface {
  name = 'CreateWorkspaceRecords1796100420000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "offer_status" AS ENUM ('pending', 'countered', 'accepted', 'declined', 'withdrawn');
    `);
    await queryRunner.query(`
      CREATE TABLE "offers" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "property_id" BIGINT NOT NULL,
        "buyer_id" BIGINT NOT NULL,
        "offered_amount" NUMERIC(14,2) NOT NULL,
        "counter_amount" NUMERIC(14,2),
        "terms" VARCHAR(500),
        "deposit_note" VARCHAR(120),
        "agent_note" VARCHAR(255),
        "status" "offer_status" NOT NULL DEFAULT 'pending',
        "decided_by" BIGINT,
        "decided_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_offers_property_id" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_offers_buyer_id" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_offers_decided_by" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_offers_amount" CHECK ("offered_amount" > 0),
        CONSTRAINT "CHK_offers_counter" CHECK ("status" <> 'countered' OR "counter_amount" > 0)
      );
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_offers_one_open_per_buyer_property"
        ON "offers" ("buyer_id", "property_id") WHERE "status" IN ('pending', 'countered');
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_offers_property_id_status" ON "offers" ("property_id", "status");
    `);

    await queryRunner.query(`
      CREATE TYPE "deal_type" AS ENUM ('sale', 'rent');
    `);
    await queryRunner.query(`
      CREATE TYPE "payment_record_status" AS ENUM ('pending', 'paid', 'refunded');
    `);
    await queryRunner.query(`
      CREATE TABLE "payment_records" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "reference" VARCHAR(12) NOT NULL,
        "record_date" DATE NOT NULL,
        "deal_type" "deal_type" NOT NULL,
        "client_name" VARCHAR(120) NOT NULL,
        "property_id" BIGINT,
        "property_title" VARCHAR(150) NOT NULL,
        "location" VARCHAR(120) NOT NULL,
        "agent_id" BIGINT NOT NULL,
        "amount" NUMERIC(14,2) NOT NULL,
        "monthly_rent" NUMERIC(14,2),
        "lease_months" SMALLINT,
        "commission" NUMERIC(14,2) NOT NULL,
        "status" "payment_record_status" NOT NULL DEFAULT 'pending',
        "notes" VARCHAR(255),
        "is_demo" BOOLEAN NOT NULL DEFAULT true,
        "recorded_by" BIGINT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_payment_records_reference" UNIQUE ("reference"),
        CONSTRAINT "FK_payment_records_property_id" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_payment_records_agent_id" FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_payment_records_recorded_by" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_payment_records_amount" CHECK ("amount" > 0 AND "commission" >= 0),
        CONSTRAINT "CHK_payment_records_rent" CHECK (
          "deal_type" = 'sale'
          OR ("monthly_rent" > 0 AND "lease_months" BETWEEN 1 AND 120)
        )
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_payment_records_agent_id_date" ON "payment_records" ("agent_id", "record_date" DESC);
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_payment_records_status" ON "payment_records" ("status");
    `);

    await queryRunner.query(`
      CREATE TABLE "agent_reviews" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "agent_id" BIGINT NOT NULL,
        "author_id" BIGINT,
        "author_label" VARCHAR(40) NOT NULL,
        "rating" SMALLINT NOT NULL,
        "body" VARCHAR(1000) NOT NULL,
        "deal_label" VARCHAR(60),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_agent_reviews_agent_id" FOREIGN KEY ("agent_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_agent_reviews_author_id" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_agent_reviews_rating" CHECK ("rating" BETWEEN 1 AND 5),
        CONSTRAINT "CHK_agent_reviews_body" CHECK (char_length(btrim("body")) BETWEEN 5 AND 1000)
      );
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_agent_reviews_agent_author"
        ON "agent_reviews" ("agent_id", "author_id") WHERE "author_id" IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE "activity_logs" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "actor_id" BIGINT,
        "category" VARCHAR(20) NOT NULL,
        "action" VARCHAR(60) NOT NULL,
        "message" VARCHAR(255) NOT NULL,
        "link" VARCHAR(255),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_activity_logs_actor_id" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_activity_logs_category" CHECK ("category" IN ('listings', 'agents', 'inquiries', 'appointments', 'reservations', 'offers', 'payments', 'verification', 'system'))
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_activity_logs_created_at" ON "activity_logs" ("created_at" DESC);
    `);

    await queryRunner.query(`
      ALTER TABLE "inquiries"
        ADD COLUMN "assigned_agent_id" BIGINT,
        ADD COLUMN "priority" VARCHAR(10) NOT NULL DEFAULT 'normal',
        ADD COLUMN "routing_status" VARCHAR(20) NOT NULL DEFAULT 'new',
        ADD COLUMN "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        ADD CONSTRAINT "FK_inquiries_assigned_agent_id" FOREIGN KEY ("assigned_agent_id") REFERENCES "users"("id") ON DELETE SET NULL,
        ADD CONSTRAINT "CHK_inquiries_priority" CHECK ("priority" IN ('normal', 'high', 'urgent')),
        ADD CONSTRAINT "CHK_inquiries_routing_status" CHECK ("routing_status" IN ('new', 'assigned', 'contacted', 'tour_scheduled', 'in_progress', 'resolved'));
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_inquiries_assigned_agent_id" ON "inquiries" ("assigned_agent_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_inquiries_assigned_agent_id";`);
    await queryRunner.query(`
      ALTER TABLE "inquiries"
        DROP CONSTRAINT IF EXISTS "CHK_inquiries_routing_status",
        DROP CONSTRAINT IF EXISTS "CHK_inquiries_priority",
        DROP CONSTRAINT IF EXISTS "FK_inquiries_assigned_agent_id",
        DROP COLUMN IF EXISTS "updated_at",
        DROP COLUMN IF EXISTS "routing_status",
        DROP COLUMN IF EXISTS "priority",
        DROP COLUMN IF EXISTS "assigned_agent_id";
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "activity_logs";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "agent_reviews";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "payment_records";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "payment_record_status";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "deal_type";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "offers";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "offer_status";`);
  }
}
