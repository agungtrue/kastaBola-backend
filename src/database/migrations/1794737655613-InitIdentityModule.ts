import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794737655613 implements MigrationInterface {
    name = 'InitIdentityModule1794737655613'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."events_sporttype_enum" AS ENUM('FUTSAL', 'MINI_SOCCER', 'FOOTBALL')`);
        await queryRunner.query(`ALTER TABLE "events" ADD "sportType" "public"."events_sporttype_enum" NOT NULL DEFAULT 'MINI_SOCCER'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "sportType"`);
        await queryRunner.query(`DROP TYPE "public"."events_sporttype_enum"`);
    }

}
