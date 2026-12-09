import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1796820644190 implements MigrationInterface {
    name = 'InitIdentityModule1796820644190'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" ADD "is_registration_locked" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "is_registration_locked"`);
    }

}
