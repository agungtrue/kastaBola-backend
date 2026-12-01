import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794727420213 implements MigrationInterface {
    name = 'InitIdentityModule1794727420213'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" ADD "show_participants" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "show_participants"`);
    }

}
