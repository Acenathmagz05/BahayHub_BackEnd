import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateFavorites1795926420000 implements MigrationInterface {
  name = 'CreateFavorites1795926420000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "favorites" (
        "user_id" BIGINT NOT NULL,
        "property_id" BIGINT NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_favorites" PRIMARY KEY ("user_id", "property_id"),
        CONSTRAINT "FK_favorites_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_favorites_property_id" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS "favorites";
    `);
  }
}
