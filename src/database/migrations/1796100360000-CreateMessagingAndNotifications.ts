import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Revision item 25: conversations between two users of different roles,
 * their messages with read state, and per-user notifications for the bell.
 * user_a_id is always the smaller user id, so a pair has one row per listing.
 */
export class CreateMessagingAndNotifications1796100360000
  implements MigrationInterface
{
  name = 'CreateMessagingAndNotifications1796100360000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "conversations" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "user_a_id" BIGINT NOT NULL,
        "user_b_id" BIGINT NOT NULL,
        "property_id" BIGINT,
        "topic" VARCHAR(60) NOT NULL DEFAULT 'Conversation',
        "last_message_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_conversations_user_a_id" FOREIGN KEY ("user_a_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_conversations_user_b_id" FOREIGN KEY ("user_b_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_conversations_property_id" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_conversations_order" CHECK ("user_a_id" < "user_b_id")
      );
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_conversations_pair_property"
        ON "conversations" ("user_a_id", "user_b_id", COALESCE("property_id", 0));
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_conversations_user_b_id" ON "conversations" ("user_b_id");
    `);

    await queryRunner.query(`
      CREATE TABLE "messages" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "conversation_id" BIGINT NOT NULL,
        "sender_id" BIGINT NOT NULL,
        "body" VARCHAR(500) NOT NULL,
        "read_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_messages_conversation_id" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_messages_sender_id" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_messages_body" CHECK (char_length(btrim("body")) BETWEEN 1 AND 500)
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_messages_conversation_id_created_at" ON "messages" ("conversation_id", "created_at");
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_messages_unread" ON "messages" ("conversation_id") WHERE "read_at" IS NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "user_id" BIGINT NOT NULL,
        "type" VARCHAR(30) NOT NULL,
        "title" VARCHAR(120) NOT NULL,
        "body" VARCHAR(255) NOT NULL DEFAULT '',
        "link" VARCHAR(255),
        "read_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "FK_notifications_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      );
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_notifications_user_id_created_at" ON "notifications" ("user_id", "created_at" DESC);
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_notifications_unread" ON "notifications" ("user_id") WHERE "read_at" IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "notifications";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "messages";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "conversations";`);
  }
}
