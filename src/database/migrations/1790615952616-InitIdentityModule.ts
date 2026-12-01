import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1790615952616 implements MigrationInterface {
    name = 'InitIdentityModule1790615952616'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "teams" ADD "createdById" uuid`);
        await queryRunner.query(`ALTER TYPE "public"."team_players_role_enum" ADD VALUE 'OWNER'`);
        await queryRunner.query(`ALTER TYPE "public"."team_players_role_enum" ADD VALUE 'MANAGER'`);
        await queryRunner.query(`ALTER TABLE "teams" ADD CONSTRAINT "FK_4c0451072950a6582e423c4ccc5" FOREIGN KEY ("createdById") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "teams" DROP CONSTRAINT "FK_4c0451072950a6582e423c4ccc5"`);
        await queryRunner.query(`CREATE TYPE "public"."team_players_role_enum_old" AS ENUM('CAPTAIN', 'PLAYER', 'GUEST')`);
        await queryRunner.query(`ALTER TABLE "team_players" ALTER COLUMN "role" TYPE "public"."team_players_role_enum_old" USING "role"::"text"::"public"."team_players_role_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."team_players_role_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."team_players_role_enum_old" RENAME TO "team_players_role_enum"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "createdById"`);
    }

}
