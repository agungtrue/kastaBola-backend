import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794757837912 implements MigrationInterface {
    name = 'InitIdentityModule1794757837912'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matches" DROP CONSTRAINT "FK_c5505de389fa5fca7ddce29fa49"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP CONSTRAINT "FK_999a74ecaebaf96816112445a09"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7f77b33065553b386625c4e052"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f467ff96d98fc77b272edc8e0c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7640cbfcc0f126d47fcfa550c6"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "homeTeamId"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "awayTeamId"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "homeScore"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "awayScore"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "createdAt"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "updatedAt"`);
        await queryRunner.query(`CREATE TYPE "public"."events_schedule_status_enum" AS ENUM('NONE', 'DRAFT', 'PUBLISHED')`);
        await queryRunner.query(`ALTER TABLE "events" ADD "schedule_status" "public"."events_schedule_status_enum" NOT NULL DEFAULT 'NONE'`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "match_number" integer NOT NULL`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "round_number" integer NOT NULL DEFAULT '1'`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "round_label" character varying(60) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "kickoff_time" character varying(20) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "home_team_id" uuid`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "away_team_id" uuid`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "pitch_name" character varying(60) NOT NULL DEFAULT 'Lapangan 1'`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "home_placeholder" character varying(80)`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "away_placeholder" character varying(80)`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "home_score" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "away_score" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "created_at" TIMESTAMP NOT NULL DEFAULT now()`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "updated_at" TIMESTAMP NOT NULL DEFAULT now()`);
        await queryRunner.query(`ALTER TYPE "public"."matches_status_enum" RENAME TO "matches_status_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."matches_status_enum" AS ENUM('DRAFT', 'SCHEDULED', 'LIVE', 'FINISHED', 'CANCELLED')`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" TYPE "public"."matches_status_enum" USING "status"::"text"::"public"."matches_status_enum"`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" SET DEFAULT 'DRAFT'`);
        await queryRunner.query(`DROP TYPE "public"."matches_status_enum_old"`);
        await queryRunner.query(`ALTER TYPE "public"."matches_status_enum" RENAME TO "matches_status_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."matches_status_enum" AS ENUM('DRAFT', 'SCHEDULED', 'LIVE', 'FINISHED', 'CANCELLED')`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" TYPE "public"."matches_status_enum" USING "status"::"text"::"public"."matches_status_enum"`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" SET DEFAULT 'DRAFT'`);
        await queryRunner.query(`DROP TYPE "public"."matches_status_enum_old"`);
        await queryRunner.query(`CREATE INDEX "IDX_71bc8c0d458479a91a53cb37ba" ON "matches"  ("away_team_id", "status", "created_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_274a7147ecd8eceb36bf76c5fb" ON "matches"  ("home_team_id", "status", "created_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_27d403065e94fbde60e4940c6c" ON "matches"  ("mode", "status", "created_at") `);
        await queryRunner.query(`ALTER TABLE "matches" ADD CONSTRAINT "FK_bb25f11ea6fa78b344a68923769" FOREIGN KEY ("home_team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "matches" ADD CONSTRAINT "FK_e457f057d971e464c1ebf6378c5" FOREIGN KEY ("away_team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matches" DROP CONSTRAINT "FK_e457f057d971e464c1ebf6378c5"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP CONSTRAINT "FK_bb25f11ea6fa78b344a68923769"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_27d403065e94fbde60e4940c6c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_274a7147ecd8eceb36bf76c5fb"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_71bc8c0d458479a91a53cb37ba"`);
        await queryRunner.query(`CREATE TYPE "public"."matches_status_enum_old" AS ENUM('WAITING_ACCEPTANCE', 'SCHEDULED', 'LIVE', 'FINISHED')`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" TYPE "public"."matches_status_enum_old" USING "status"::"text"::"public"."matches_status_enum_old"`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" SET DEFAULT 'WAITING_ACCEPTANCE'`);
        await queryRunner.query(`DROP TYPE "public"."matches_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."matches_status_enum_old" RENAME TO "matches_status_enum"`);
        await queryRunner.query(`CREATE TYPE "public"."matches_status_enum_old" AS ENUM('WAITING_ACCEPTANCE', 'SCHEDULED', 'LIVE', 'FINISHED')`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" TYPE "public"."matches_status_enum_old" USING "status"::"text"::"public"."matches_status_enum_old"`);
        await queryRunner.query(`ALTER TABLE "matches" ALTER COLUMN "status" SET DEFAULT 'WAITING_ACCEPTANCE'`);
        await queryRunner.query(`DROP TYPE "public"."matches_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."matches_status_enum_old" RENAME TO "matches_status_enum"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "updated_at"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "created_at"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "away_score"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "home_score"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "away_placeholder"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "home_placeholder"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "pitch_name"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "away_team_id"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "home_team_id"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "kickoff_time"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "round_label"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "round_number"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "match_number"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "schedule_status"`);
        await queryRunner.query(`DROP TYPE "public"."events_schedule_status_enum"`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "updatedAt" TIMESTAMP NOT NULL DEFAULT now()`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "createdAt" TIMESTAMP NOT NULL DEFAULT now()`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "awayScore" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "homeScore" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "awayTeamId" uuid`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "homeTeamId" uuid NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_7640cbfcc0f126d47fcfa550c6" ON "matches" USING btree ("mode", "status", "createdAt") `);
        await queryRunner.query(`CREATE INDEX "IDX_f467ff96d98fc77b272edc8e0c" ON "matches" USING btree ("status", "homeTeamId", "createdAt") `);
        await queryRunner.query(`CREATE INDEX "IDX_7f77b33065553b386625c4e052" ON "matches" USING btree ("status", "awayTeamId", "createdAt") `);
        await queryRunner.query(`ALTER TABLE "matches" ADD CONSTRAINT "FK_999a74ecaebaf96816112445a09" FOREIGN KEY ("homeTeamId") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "matches" ADD CONSTRAINT "FK_c5505de389fa5fca7ddce29fa49" FOREIGN KEY ("awayTeamId") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

}
