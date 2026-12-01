import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1795600427313 implements MigrationInterface {
    name = 'InitIdentityModule1795600427313'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" ADD "is_premium_unlocked" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "events" ADD "include_first_aid" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "events" ADD "include_laundry" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "events" ADD "additional_facilities" jsonb`);
        await queryRunner.query(`ALTER TABLE "events" ADD "match_rules" jsonb`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "match_rules"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "additional_facilities"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "include_laundry"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "include_first_aid"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "is_premium_unlocked"`);
    }

}
