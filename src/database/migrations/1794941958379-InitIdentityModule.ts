import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794941958379 implements MigrationInterface {
    name = 'InitIdentityModule1794941958379'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matches" ADD "isVerifiedStats" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "currentPeriod" character varying(20) NOT NULL DEFAULT 'NOT_STARTED'`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "periodStartedAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "elapsedSecondsBeforePause" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "match_lineups" ADD "jerseyNumber" integer`);
        await queryRunner.query(`CREATE INDEX "IDX_20d992b4386b7ab518179b6d92" ON "match_events"  ("targetPlayerId", "type") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_20d992b4386b7ab518179b6d92"`);
        await queryRunner.query(`ALTER TABLE "match_lineups" DROP COLUMN "jerseyNumber"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "elapsedSecondsBeforePause"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "periodStartedAt"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "currentPeriod"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "isVerifiedStats"`);
    }

}
