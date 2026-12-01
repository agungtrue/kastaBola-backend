import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794741124114 implements MigrationInterface {
    name = 'InitIdentityModule1794741124114'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "teams" ALTER COLUMN "shortCode" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "teams" ALTER COLUMN "shortCode" DROP NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "teams" ALTER COLUMN "shortCode" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "teams" ALTER COLUMN "shortCode" SET NOT NULL`);
    }

}
