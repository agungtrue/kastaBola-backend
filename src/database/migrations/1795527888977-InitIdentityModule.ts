import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1795527888977 implements MigrationInterface {
    name = 'InitIdentityModule1795527888977'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "players" ADD "bannerUrl" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "players" ADD "city" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "players" ADD "bio" text`);
        await queryRunner.query(`ALTER TABLE "players" ADD "socialMedia" jsonb`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "socialMedia"`);
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "bio"`);
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "city"`);
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "bannerUrl"`);
    }

}
