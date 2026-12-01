import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1790705297125 implements MigrationInterface {
    name = 'InitIdentityModule1790705297125'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."subscription_plans_type_enum" AS ENUM('PAY_PER_EVENT', 'MONTHLY_SUBS', 'YEARLY_SUBS')`);
        await queryRunner.query(`CREATE TABLE "subscription_plans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying(100) NOT NULL, "code" character varying(50) NOT NULL, "type" "public"."subscription_plans_type_enum" NOT NULL DEFAULT 'PAY_PER_EVENT', "price" integer NOT NULL, "duration_days" integer NOT NULL DEFAULT '1', "features" jsonb, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_2d2df70a81d37c893ef216caf8a" UNIQUE ("code"), CONSTRAINT "PK_9ab8fe6918451ab3d0a4fb6bb0c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_2d2df70a81d37c893ef216caf8" ON "subscription_plans"  ("code") `);
        await queryRunner.query(`CREATE TYPE "public"."subscription_invoices_status_enum" AS ENUM('PENDING', 'PAID', 'EXPIRED', 'FAILED')`);
        await queryRunner.query(`CREATE TABLE "subscription_invoices" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "invoice_number" character varying(100) NOT NULL, "created_by_id" uuid NOT NULL, "organizer_id" uuid, "plan_id" uuid NOT NULL, "event_id" uuid, "amount" integer NOT NULL, "status" "public"."subscription_invoices_status_enum" NOT NULL DEFAULT 'PENDING', "payment_gateway_tx_id" character varying(100), "payment_url" character varying(255), "paid_at" TIMESTAMP WITH TIME ZONE, "expired_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "UQ_6c62b1deceda54a99b61dec8857" UNIQUE ("invoice_number"), CONSTRAINT "PK_7050ae7d81f0f0207b8f1cd2efc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_4373c52e716ea322b3071e8ac0" ON "subscription_invoices"  ("organizer_id", "status") `);
        await queryRunner.query(`CREATE INDEX "IDX_c8631d175eabb8b21227ad9691" ON "subscription_invoices"  ("created_by_id", "status") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_6c62b1deceda54a99b61dec885" ON "subscription_invoices"  ("invoice_number") `);
        await queryRunner.query(`CREATE TYPE "public"."subscriptions_status_enum" AS ENUM('ACTIVE', 'EXPIRED', 'CANCELLED')`);
        await queryRunner.query(`CREATE TABLE "subscriptions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "created_by_id" uuid NOT NULL, "organizer_id" uuid, "plan_id" uuid NOT NULL, "status" "public"."subscriptions_status_enum" NOT NULL DEFAULT 'ACTIVE', "start_date" TIMESTAMP WITH TIME ZONE NOT NULL, "end_date" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_a87248d73155605cf782be9ee5e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_6baaf18540d79e79c813263013" ON "subscriptions"  ("created_by_id", "status") `);
        await queryRunner.query(`CREATE INDEX "IDX_1cb7f30582b51d35e95a8566ca" ON "subscriptions"  ("organizer_id", "status") `);
        await queryRunner.query(`ALTER TABLE "subscription_invoices" ADD CONSTRAINT "FK_03999c097f8405ab85776e023ab" FOREIGN KEY ("created_by_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "subscription_invoices" ADD CONSTRAINT "FK_242f47e33fb9ec2246fbedea12b" FOREIGN KEY ("organizer_id") REFERENCES "organizers"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "subscription_invoices" ADD CONSTRAINT "FK_287b9b748c0928e5652926df23b" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "subscription_invoices" ADD CONSTRAINT "FK_d3c19af3dfa65794d01f116f58e" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "subscriptions" ADD CONSTRAINT "FK_48b86f9dcc4f61210091badb7bd" FOREIGN KEY ("created_by_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "subscriptions" ADD CONSTRAINT "FK_9fc0dc7bd257a94739801aee1f4" FOREIGN KEY ("organizer_id") REFERENCES "organizers"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "subscriptions" ADD CONSTRAINT "FK_e45fca5d912c3a2fab512ac25dc" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_e45fca5d912c3a2fab512ac25dc"`);
        await queryRunner.query(`ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_9fc0dc7bd257a94739801aee1f4"`);
        await queryRunner.query(`ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_48b86f9dcc4f61210091badb7bd"`);
        await queryRunner.query(`ALTER TABLE "subscription_invoices" DROP CONSTRAINT "FK_d3c19af3dfa65794d01f116f58e"`);
        await queryRunner.query(`ALTER TABLE "subscription_invoices" DROP CONSTRAINT "FK_287b9b748c0928e5652926df23b"`);
        await queryRunner.query(`ALTER TABLE "subscription_invoices" DROP CONSTRAINT "FK_242f47e33fb9ec2246fbedea12b"`);
        await queryRunner.query(`ALTER TABLE "subscription_invoices" DROP CONSTRAINT "FK_03999c097f8405ab85776e023ab"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1cb7f30582b51d35e95a8566ca"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6baaf18540d79e79c813263013"`);
        await queryRunner.query(`DROP TABLE "subscriptions"`);
        await queryRunner.query(`DROP TYPE "public"."subscriptions_status_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6c62b1deceda54a99b61dec885"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c8631d175eabb8b21227ad9691"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4373c52e716ea322b3071e8ac0"`);
        await queryRunner.query(`DROP TABLE "subscription_invoices"`);
        await queryRunner.query(`DROP TYPE "public"."subscription_invoices_status_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2d2df70a81d37c893ef216caf8"`);
        await queryRunner.query(`DROP TABLE "subscription_plans"`);
        await queryRunner.query(`DROP TYPE "public"."subscription_plans_type_enum"`);
    }

}
