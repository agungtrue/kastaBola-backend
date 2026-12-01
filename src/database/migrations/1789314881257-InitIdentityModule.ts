import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1789314881257 implements MigrationInterface {
    name = 'InitIdentityModule1789314881257'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TYPE "public"."events_eventtype_enum" ADD VALUE 'FEO_MATCH'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."events_eventtype_enum_old" AS ENUM('OPEN_MATCH', 'MINI_LEAGUE', 'SPARING_HOST')`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "eventType" TYPE "public"."events_eventtype_enum_old" USING "eventType"::"text"::"public"."events_eventtype_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."events_eventtype_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."events_eventtype_enum_old" RENAME TO "events_eventtype_enum"`);
    }
}