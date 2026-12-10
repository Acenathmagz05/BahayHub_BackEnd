import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Revision item 21 and the buyer ID check screen.
 * agent_credentials: one PRC application per agent (license details, TIN,
 *   consent) with an admin decision.
 * agent_documents: one private file per document kind (license photo, ID,
 *   resume, clearance, 2x2 photo, PTR, CPD, organization membership).
 * buyer_id_checks: one ID check per client.
 * Files are stored in Cloudinary as authenticated (private) assets; only the
 * owner and admins can get a short-lived link. None of this is public.
 */
export class CreateVerificationTables1796100300000 implements MigrationInterface {
  name = 'CreateVerificationTables1796100300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "review_status" AS ENUM ('pending_review', 'verified', 'rejected');
    `);
    await queryRunner.query(`
      CREATE TYPE "document_status" AS ENUM ('pending', 'approved', 'rejected');
    `);

    await queryRunner.query(`
      CREATE TABLE "agent_credentials" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "user_id" BIGINT NOT NULL,
        "prc_license_no" VARCHAR(30) NOT NULL,
        "license_type" VARCHAR(30) NOT NULL,
        "expiry_date" DATE NOT NULL,
        "years_experience" SMALLINT NOT NULL DEFAULT 0,
        "areas_served" VARCHAR(255) NOT NULL,
        "supervising_broker" VARCHAR(120),
        "tin" VARCHAR(12),
        "status" "review_status" NOT NULL DEFAULT 'pending_review',
        "rejection_reason" VARCHAR(255),
        "reviewed_by" BIGINT,
        "reviewed_at" TIMESTAMPTZ,
        "consent_at" TIMESTAMPTZ NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_agent_credentials_user_id" UNIQUE ("user_id"),
        CONSTRAINT "UQ_agent_credentials_prc_license_no" UNIQUE ("prc_license_no"),
        CONSTRAINT "FK_agent_credentials_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_agent_credentials_reviewed_by" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_agent_credentials_license_type" CHECK ("license_type" IN ('Real Estate Broker', 'Salesperson')),
        CONSTRAINT "CHK_agent_credentials_years" CHECK ("years_experience" BETWEEN 0 AND 99),
        CONSTRAINT "CHK_agent_credentials_broker" CHECK ("license_type" <> 'Salesperson' OR "supervising_broker" IS NOT NULL),
        CONSTRAINT "CHK_agent_credentials_tin" CHECK ("tin" IS NULL OR "tin" ~ '^[0-9]{9,12}$'),
        CONSTRAINT "CHK_agent_credentials_rejection" CHECK ("status" <> 'rejected' OR "rejection_reason" IS NOT NULL)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "agent_documents" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "credential_id" BIGINT NOT NULL,
        "kind" VARCHAR(20) NOT NULL,
        "file_public_id" VARCHAR(255) NOT NULL,
        "file_name" VARCHAR(255) NOT NULL,
        "mime_type" VARCHAR(60) NOT NULL,
        "size_bytes" INTEGER NOT NULL,
        "status" "document_status" NOT NULL DEFAULT 'pending',
        "rejection_reason" VARCHAR(255),
        "reviewed_by" BIGINT,
        "reviewed_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_agent_documents_credential_kind" UNIQUE ("credential_id", "kind"),
        CONSTRAINT "FK_agent_documents_credential_id" FOREIGN KEY ("credential_id") REFERENCES "agent_credentials"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_agent_documents_reviewed_by" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_agent_documents_kind" CHECK ("kind" IN ('license', 'gov_id', 'resume', 'nbi', 'photo', 'ptr', 'cpd', 'org')),
        CONSTRAINT "CHK_agent_documents_size" CHECK ("size_bytes" BETWEEN 1 AND 2097152)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE "buyer_id_checks" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "user_id" BIGINT NOT NULL,
        "phone" VARCHAR(20) NOT NULL,
        "id_type" VARCHAR(40) NOT NULL,
        "id_last4" VARCHAR(4) NOT NULL,
        "file_public_id" VARCHAR(255),
        "file_name" VARCHAR(255),
        "mime_type" VARCHAR(60),
        "size_bytes" INTEGER,
        "status" "review_status" NOT NULL DEFAULT 'pending_review',
        "rejection_reason" VARCHAR(255),
        "reviewed_by" BIGINT,
        "reviewed_at" TIMESTAMPTZ,
        "consent_at" TIMESTAMPTZ NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_buyer_id_checks_user_id" UNIQUE ("user_id"),
        CONSTRAINT "FK_buyer_id_checks_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_buyer_id_checks_reviewed_by" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_buyer_id_checks_last4" CHECK ("id_last4" ~ '^[A-Za-z0-9]{1,4}$'),
        CONSTRAINT "CHK_buyer_id_checks_rejection" CHECK ("status" <> 'rejected' OR "rejection_reason" IS NOT NULL)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_agent_credentials_status" ON "agent_credentials" ("status");
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_buyer_id_checks_status" ON "buyer_id_checks" ("status");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "buyer_id_checks";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "agent_documents";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "agent_credentials";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "document_status";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "review_status";`);
  }
}
