import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1795024925628 implements MigrationInterface {
    name = 'InitIdentityModule1795024925628'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_c25e4080fc3803e05200d85a5d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d97f2ef60b2b87198225630d0a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_20d992b4386b7ab518179b6d92"`);
        await queryRunner.query(`ALTER TYPE "public"."match_events_teamside_enum" RENAME TO "match_events_teamside_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."match_events_teamside_enum" AS ENUM('HOME', 'AWAY')`);
        await queryRunner.query(`ALTER TABLE "match_events" ALTER COLUMN "teamSide" TYPE "public"."match_events_teamside_enum" USING "teamSide"::"text"::"public"."match_events_teamside_enum"`);
        await queryRunner.query(`DROP TYPE "public"."match_events_teamside_enum_old"`);
        await queryRunner.query(`ALTER TYPE "public"."match_events_type_enum" ADD VALUE 'OWN_GOAL'`);
        await queryRunner.query(`ALTER TYPE "public"."match_events_type_enum" ADD VALUE 'SAVE'`);
        await queryRunner.query(`ALTER TYPE "public"."match_events_type_enum" ADD VALUE 'BLOCK'`);
        await queryRunner.query(`ALTER TYPE "public"."match_events_cardtype_enum" RENAME TO "match_events_cardtype_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."match_events_cardtype_enum" AS ENUM('YELLOW', 'RED')`);
        await queryRunner.query(`ALTER TABLE "match_events" ALTER COLUMN "cardType" TYPE "public"."match_events_cardtype_enum" USING "cardType"::"text"::"public"."match_events_cardtype_enum"`);
        await queryRunner.query(`DROP TYPE "public"."match_events_cardtype_enum_old"`);
        await queryRunner.query(`CREATE INDEX "IDX_20d992b4386b7ab518179b6d92" ON "match_events"  ("targetPlayerId", "type") `);
        await queryRunner.query(`CREATE INDEX "IDX_c25e4080fc3803e05200d85a5d" ON "match_events"  ("assistPlayerId", "type") `);
        await queryRunner.query(`CREATE INDEX "IDX_d97f2ef60b2b87198225630d0a" ON "match_events"  ("scorerPlayerId", "type") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_d97f2ef60b2b87198225630d0a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c25e4080fc3803e05200d85a5d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_20d992b4386b7ab518179b6d92"`);
        await queryRunner.query(`CREATE TYPE "public"."match_events_cardtype_enum_old" AS ENUM('yellow', 'red')`);
        await queryRunner.query(`ALTER TABLE "match_events" ALTER COLUMN "cardType" TYPE "public"."match_events_cardtype_enum_old" USING "cardType"::"text"::"public"."match_events_cardtype_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."match_events_cardtype_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."match_events_cardtype_enum_old" RENAME TO "match_events_cardtype_enum"`);
        await queryRunner.query(`CREATE TYPE "public"."match_events_type_enum_old" AS ENUM('GOAL', 'CARD')`);
        await queryRunner.query(`ALTER TABLE "match_events" ALTER COLUMN "type" TYPE "public"."match_events_type_enum_old" USING "type"::"text"::"public"."match_events_type_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."match_events_type_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."match_events_type_enum_old" RENAME TO "match_events_type_enum"`);
        await queryRunner.query(`CREATE TYPE "public"."match_events_teamside_enum_old" AS ENUM('home', 'away')`);
        await queryRunner.query(`ALTER TABLE "match_events" ALTER COLUMN "teamSide" TYPE "public"."match_events_teamside_enum_old" USING "teamSide"::"text"::"public"."match_events_teamside_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."match_events_teamside_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."match_events_teamside_enum_old" RENAME TO "match_events_teamside_enum"`);
        await queryRunner.query(`CREATE INDEX "IDX_20d992b4386b7ab518179b6d92" ON "match_events" USING btree ("type", "targetPlayerId") `);
        await queryRunner.query(`CREATE INDEX "IDX_d97f2ef60b2b87198225630d0a" ON "match_events" USING btree ("type", "scorerPlayerId") `);
        await queryRunner.query(`CREATE INDEX "IDX_c25e4080fc3803e05200d85a5d" ON "match_events" USING btree ("type", "assistPlayerId") `);
    }

}
