import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1798375305881 implements MigrationInterface {
    name = 'InitIdentityModule1798375305881'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "subscription_invoices" ADD "is_trial" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6baaf18540d79e79c813263013"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1cb7f30582b51d35e95a8566ca"`);
        await queryRunner.query(`ALTER TYPE "public"."subscriptions_status_enum" ADD VALUE 'TRIAL'`);
        await queryRunner.query(`CREATE INDEX "IDX_6baaf18540d79e79c813263013" ON "subscriptions"  ("created_by_id", "status") `);
        await queryRunner.query(`CREATE INDEX "IDX_1cb7f30582b51d35e95a8566ca" ON "subscriptions"  ("organizer_id", "status") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_1cb7f30582b51d35e95a8566ca"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6baaf18540d79e79c813263013"`);
        await queryRunner.query(`CREATE TYPE "public"."subscriptions_status_enum_old" AS ENUM('ACTIVE', 'EXPIRED', 'CANCELLED')`);
        await queryRunner.query(`ALTER TABLE "subscriptions" ALTER COLUMN "status" TYPE "public"."subscriptions_status_enum_old" USING "status"::"text"::"public"."subscriptions_status_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."subscriptions_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."subscriptions_status_enum_old" RENAME TO "subscriptions_status_enum"`);
        await queryRunner.query(`CREATE INDEX "IDX_1cb7f30582b51d35e95a8566ca" ON "subscriptions" USING btree ("organizer_id", "status") `);
        await queryRunner.query(`CREATE INDEX "IDX_6baaf18540d79e79c813263013" ON "subscriptions" USING btree ("created_by_id", "status") `);
        await queryRunner.query(`ALTER TABLE "subscription_invoices" DROP COLUMN "is_trial"`);
    }

}
