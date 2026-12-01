import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794230810645 implements MigrationInterface {
    name = 'InitIdentityModule1794230810645'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" ADD "slug" character varying(180) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "events" ADD CONSTRAINT "UQ_05bd884c03d3f424e2204bd14cd" UNIQUE ("slug")`);
        await queryRunner.query(`CREATE INDEX "IDX_05bd884c03d3f424e2204bd14c" ON "events"  ("slug") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_05bd884c03d3f424e2204bd14c"`);
        await queryRunner.query(`ALTER TABLE "events" DROP CONSTRAINT "UQ_05bd884c03d3f424e2204bd14cd"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "slug"`);
    }

}
