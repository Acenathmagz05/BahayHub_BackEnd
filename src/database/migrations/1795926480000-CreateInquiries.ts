import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInquiries1795926480000 implements MigrationInterface {
  name = 'CreateInquiries1795926480000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "inquiry_status" AS ENUM ('new', 'read', 'replied', 'closed');
    `);

    await queryRunner.query(`
      CREATE TABLE "inquiries" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "property_id" BIGINT NOT NULL,
        "client_id" BIGINT NOT NULL,
        "message" TEXT NOT NULL,
        "status" "inquiry_status" NOT NULL DEFAULT 'new',
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_inquiries_property_id" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_inquiries_client_id" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_inquiries_message_length" CHECK (char_length("message") BETWEEN 10 AND 2000)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_inquiries_property_id" ON "inquiries" ("property_id");
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_inquiries_client_id" ON "inquiries" ("client_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_inquiries_client_id";
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_inquiries_property_id";
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS "inquiries";
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS "inquiry_status";
    `);
  }
}
