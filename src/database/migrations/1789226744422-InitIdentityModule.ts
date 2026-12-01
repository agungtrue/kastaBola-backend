import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1789226744422 implements MigrationInterface {
    name = 'InitIdentityModule1789226744422'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "players" ADD "customerId" uuid NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_2e3a977dc669ef1d775afcc762" ON "players"  ("customerId", "isActive") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_68aa3376d5bcbe642be36458fa" ON "players"  ("customerId", "teamId") `);
        await queryRunner.query(`ALTER TABLE "players" ADD CONSTRAINT "FK_d663d0ae9313539e28b9a6b4e05" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "players" DROP CONSTRAINT "FK_d663d0ae9313539e28b9a6b4e05"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_68aa3376d5bcbe642be36458fa"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2e3a977dc669ef1d775afcc762"`);
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "customerId"`);
    }

}
