import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1795189411800 implements MigrationInterface {
    name = 'InitIdentityModule1795189411800'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matches" ADD "homePenaltyScore" integer`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "awayPenaltyScore" integer`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "awayPenaltyScore"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "homePenaltyScore"`);
    }

}
