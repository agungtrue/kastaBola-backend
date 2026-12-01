import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794766287478 implements MigrationInterface {
    name = 'InitIdentityModule1794766287478'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" ADD "pitchCount" integer NOT NULL DEFAULT '1'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "pitchCount"`);
    }

}
