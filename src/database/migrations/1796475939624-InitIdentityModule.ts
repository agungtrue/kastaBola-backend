import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1796475939624 implements MigrationInterface {
    name = 'InitIdentityModule1796475939624'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."team_players_status_enum" AS ENUM('PENDING_PLAYER', 'PENDING_TEAM', 'ACTIVE', 'REJECTED')`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD "status" "public"."team_players_status_enum" NOT NULL DEFAULT 'ACTIVE'`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ea761c235c9a82473691b229af"`);
        await queryRunner.query(`ALTER TYPE "public"."event_registrations_status_enum" ADD VALUE 'INVITED_TEAM'`);
        await queryRunner.query(`CREATE INDEX "IDX_ea761c235c9a82473691b229af" ON "event_registrations"  ("event_id", "status") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_ea761c235c9a82473691b229af"`);
        await queryRunner.query(`CREATE TYPE "public"."event_registrations_status_enum_old" AS ENUM('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED')`);
        await queryRunner.query(`ALTER TABLE "event_registrations" ALTER COLUMN "status" TYPE "public"."event_registrations_status_enum_old" USING "status"::"text"::"public"."event_registrations_status_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."event_registrations_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."event_registrations_status_enum_old" RENAME TO "event_registrations_status_enum"`);
        await queryRunner.query(`CREATE INDEX "IDX_ea761c235c9a82473691b229af" ON "event_registrations" USING btree ("event_id", "status") `);
        await queryRunner.query(`ALTER TABLE "team_players" DROP COLUMN "status"`);
        await queryRunner.query(`DROP TYPE "public"."team_players_status_enum"`);
    }

}
