import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Agent sign-up and profile fields (revision items 1, 2, 22, 29).
 * - user_status gains 'pending' (agent applications waiting for an admin).
 * - users.verified_at drives the public "PRC Verified" label.
 * - photo_url, title and about back the editable profile screens.
 * The PRC license number and other sensitive agent data live in
 * agent_credentials (owner and admin only), never on users.
 */
export class AddAgentAccountFields1796100000000 implements MigrationInterface {
  name = 'AddAgentAccountFields1796100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "user_status" ADD VALUE IF NOT EXISTS 'pending' AFTER 'active';
    `);

    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN "verified_at" TIMESTAMPTZ,
        ADD COLUMN "photo_url" VARCHAR(500),
        ADD COLUMN "title" VARCHAR(100),
        ADD COLUMN "about" VARCHAR(1000);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN IF EXISTS "about",
        DROP COLUMN IF EXISTS "title",
        DROP COLUMN IF EXISTS "photo_url",
        DROP COLUMN IF EXISTS "verified_at";
    `);
    // PostgreSQL cannot drop an enum value; pending users become inactive.
    await queryRunner.query(`
      UPDATE "users" SET "status" = 'inactive' WHERE "status" = 'pending';
    `);
  }
}
