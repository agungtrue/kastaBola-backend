import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1789323424788 implements MigrationInterface {
    name = 'InitIdentityModule1789323424788'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" ADD "pricePerTeam" integer NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "pricePerTeam"`);
    }

}
