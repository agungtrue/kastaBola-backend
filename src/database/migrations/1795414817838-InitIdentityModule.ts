import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1795414817838 implements MigrationInterface {
    name = 'InitIdentityModule1795414817838'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "avatar_url" text`);
        await queryRunner.query(`ALTER TABLE "users" ADD "auth_provider" character varying(20) NOT NULL DEFAULT 'LOCAL'`);
        await queryRunner.query(`ALTER TABLE "subscription_plans" ADD "max_premium_quota" integer NOT NULL DEFAULT '2'`);
        await queryRunner.query(`ALTER TABLE "subscriptions" ADD "used_premium_quota" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "subscriptions" ADD "remaining_premium_quota" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "customers" ADD "auth_provider" character varying(20) NOT NULL DEFAULT 'LOCAL'`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL`);
        await queryRunner.query(`ALTER TYPE "public"."events_schedule_status_enum" ADD VALUE 'LIVE'`);
        await queryRunner.query(`ALTER TABLE "customers" ALTER COLUMN "password_hash" DROP NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."events_schedule_status_enum_old" AS ENUM('NONE', 'DRAFT', 'PUBLISHED')`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "schedule_status" TYPE "public"."events_schedule_status_enum_old" USING "schedule_status"::"text"::"public"."events_schedule_status_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."events_schedule_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."events_schedule_status_enum_old" RENAME TO "events_schedule_status_enum"`);
        await queryRunner.query(`ALTER TABLE "customers" ALTER COLUMN "password_hash" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "password_hash" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "auth_provider"`);
        await queryRunner.query(`ALTER TABLE "subscriptions" DROP COLUMN "remaining_premium_quota"`);
        await queryRunner.query(`ALTER TABLE "subscriptions" DROP COLUMN "used_premium_quota"`);
        await queryRunner.query(`ALTER TABLE "subscription_plans" DROP COLUMN "max_premium_quota"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "auth_provider"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "avatar_url"`);
    }

}
