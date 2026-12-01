import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1795612521252 implements MigrationInterface {
    name = 'InitIdentityModule1795612521252'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "customers" ADD "lastLoginAt" TIMESTAMP`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "lastLoginAt"`);
    }

}
