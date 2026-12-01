import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1789304898922 implements MigrationInterface {
    name = 'InitIdentityModule1789304898922'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" ADD "pitchName" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "events" ADD "durationMinutes" integer NOT NULL DEFAULT '120'`);
        await queryRunner.query(`ALTER TABLE "events" ADD "gameFormat" character varying(20) NOT NULL DEFAULT '7v7'`);
        await queryRunner.query(`ALTER TABLE "events" ADD "includeReferee" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "events" ADD "includePhotographer" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "events" ADD "includeWater" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "events" ADD "includeBibs" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "events" ADD "pitchCost" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "events" ADD "refereeFee" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "events" ADD "photographerFee" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "events" ADD "otherCosts" integer NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "otherCosts"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "photographerFee"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "refereeFee"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "pitchCost"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "includeBibs"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "includeWater"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "includePhotographer"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "includeReferee"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "gameFormat"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "durationMinutes"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "pitchName"`);
    }

}
