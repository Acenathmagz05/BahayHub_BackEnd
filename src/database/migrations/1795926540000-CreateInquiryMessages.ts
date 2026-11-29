import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInquiryMessages1795926540000 implements MigrationInterface {
  name = 'CreateInquiryMessages1795926540000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "inquiry_messages" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "inquiry_id" BIGINT NOT NULL,
        "sender_id" BIGINT NOT NULL,
        "message" TEXT NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_inquiry_messages_inquiry_id" FOREIGN KEY ("inquiry_id") REFERENCES "inquiries"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_inquiry_messages_sender_id" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_inquiry_messages_message_length" CHECK (char_length("message") BETWEEN 1 AND 2000)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_inquiry_messages_inquiry_id" ON "inquiry_messages" ("inquiry_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_inquiry_messages_inquiry_id";
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS "inquiry_messages";
    `);
  }
}
