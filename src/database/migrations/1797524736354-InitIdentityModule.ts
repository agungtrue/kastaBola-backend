import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1797524736354 implements MigrationInterface {
    name = 'InitIdentityModule1797524736354'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matches" ADD "group_name" character varying(16)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "group_name"`);
    }

}
