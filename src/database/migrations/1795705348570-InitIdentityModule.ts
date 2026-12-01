import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1795705348570 implements MigrationInterface {
    name = 'InitIdentityModule1795705348570'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TYPE "public"."events_eventtype_enum" RENAME TO "events_eventtype_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."events_eventtype_enum" AS ENUM('OPEN_MATCH', 'FEO_MATCH', 'MINI_LEAGUE', 'FUN_GAME', 'TROFEO', 'SPARING')`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "eventType" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "eventType" TYPE "public"."events_eventtype_enum" USING "eventType"::"text"::"public"."events_eventtype_enum"`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "eventType" SET DEFAULT 'OPEN_MATCH'`);
        await queryRunner.query(`DROP TYPE "public"."events_eventtype_enum_old"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."events_eventtype_enum_old" AS ENUM('OPEN_MATCH', 'MINI_LEAGUE', 'SPARING_HOST', 'FEO_MATCH', 'FUN_GAME')`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "eventType" TYPE "public"."events_eventtype_enum_old" USING "eventType"::"text"::"public"."events_eventtype_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."events_eventtype_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."events_eventtype_enum_old" RENAME TO "events_eventtype_enum"`);
        await queryRunner.query(`CREATE TYPE "public"."events_eventtype_enum_old" AS ENUM('OPEN_MATCH', 'MINI_LEAGUE', 'SPARING_HOST', 'FEO_MATCH', 'FUN_GAME')`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "eventType" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "eventType" TYPE "public"."events_eventtype_enum_old" USING "eventType"::"text"::"public"."events_eventtype_enum_old"`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "eventType" SET DEFAULT 'OPEN_MATCH'`);
        await queryRunner.query(`DROP TYPE "public"."events_eventtype_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."events_eventtype_enum_old" RENAME TO "events_eventtype_enum"`);
    }

}
