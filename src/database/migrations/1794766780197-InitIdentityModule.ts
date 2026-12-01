import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794766780197 implements MigrationInterface {
    name = 'InitIdentityModule1794766780197'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "pitchCount"`);
        await queryRunner.query(`ALTER TABLE "events" ADD "pitch_count" integer NOT NULL DEFAULT '1'`);
        await queryRunner.query(`ALTER TABLE "events" ADD "default_match_duration" integer NOT NULL DEFAULT '20'`);
        await queryRunner.query(`ALTER TABLE "events" ADD "default_break_minutes" integer NOT NULL DEFAULT '5'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "default_break_minutes"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "default_match_duration"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "pitch_count"`);
        await queryRunner.query(`ALTER TABLE "events" ADD "pitchCount" integer NOT NULL DEFAULT '1'`);
    }

}
