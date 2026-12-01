import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1795617257325 implements MigrationInterface {
    name = 'InitIdentityModule1795617257325'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_56fd409042d432fda82b8ad37d" ON "players"  ("nickname") WHERE "nickname" IS NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_56fd409042d432fda82b8ad37d"`);
    }

}
