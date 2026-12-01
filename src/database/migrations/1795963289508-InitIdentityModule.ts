import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1795963289508 implements MigrationInterface {
    name = 'InitIdentityModule1795963289508'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" ADD "maps_url" text`);
        await queryRunner.query(`ALTER TABLE "events" ADD "latitude" numeric(10,7)`);
        await queryRunner.query(`ALTER TABLE "events" ADD "longitude" numeric(10,7)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "longitude"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "latitude"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "maps_url"`);
    }

}
