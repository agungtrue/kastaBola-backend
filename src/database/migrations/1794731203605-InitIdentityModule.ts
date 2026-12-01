import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794731203605 implements MigrationInterface {
    name = 'InitIdentityModule1794731203605'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "team_players" DROP COLUMN "joinedAt"`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD "createdAt" TIMESTAMP NOT NULL DEFAULT now()`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD "updatedAt" TIMESTAMP NOT NULL DEFAULT now()`);
        await queryRunner.query(`ALTER TABLE "teams" ADD "owner_id" uuid`);
        await queryRunner.query(`ALTER TABLE "teams" ADD "is_verified" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`CREATE TYPE "public"."teams_team_type_enum" AS ENUM('OFFICIAL', 'CUSTOM_TEMP')`);
        await queryRunner.query(`ALTER TABLE "teams" ADD "team_type" "public"."teams_team_type_enum" NOT NULL DEFAULT 'OFFICIAL'`);
        await queryRunner.query(`ALTER TABLE "teams" ADD "captain_name" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "teams" ADD "ownerId" uuid`);
        await queryRunner.query(`ALTER TABLE "teams" ADD CONSTRAINT "FK_b5ebe13256317503931ecabb556" FOREIGN KEY ("ownerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "teams" DROP CONSTRAINT "FK_b5ebe13256317503931ecabb556"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "ownerId"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "captain_name"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "team_type"`);
        await queryRunner.query(`DROP TYPE "public"."teams_team_type_enum"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "is_verified"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "owner_id"`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP COLUMN "updatedAt"`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP COLUMN "createdAt"`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD "joinedAt" TIMESTAMP NOT NULL DEFAULT now()`);
    }

}
