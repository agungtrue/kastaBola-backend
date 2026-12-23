import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1798038873560 implements MigrationInterface {
    name = 'InitIdentityModule1798038873560'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "push_subscriptions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "customer_id" uuid NOT NULL, "endpoint" text NOT NULL, "p256dh" text NOT NULL, "auth" text NOT NULL, "user_agent" text, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_0008bdfd174e533a3f98bf9af16" UNIQUE ("endpoint"), CONSTRAINT "PK_757fc8f00c34f66832668dc2e53" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_b494528322110a5983eb49767f" ON "push_subscriptions"  ("customer_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_84dc6a26074eb804ebeaec2444" ON "push_subscriptions"  ("customer_id", "is_active") `);
        await queryRunner.query(`ALTER TABLE "push_subscriptions" ADD CONSTRAINT "FK_b494528322110a5983eb49767f9" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "push_subscriptions" DROP CONSTRAINT "FK_b494528322110a5983eb49767f9"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_84dc6a26074eb804ebeaec2444"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b494528322110a5983eb49767f"`);
        await queryRunner.query(`DROP TABLE "push_subscriptions"`);
    }

}
