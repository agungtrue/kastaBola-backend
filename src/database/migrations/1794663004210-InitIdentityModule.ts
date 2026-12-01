import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794663004210 implements MigrationInterface {
    name = 'InitIdentityModule1794663004210'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."event_registrations_status_enum" AS ENUM('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED')`);
        await queryRunner.query(`CREATE TABLE "event_registrations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "event_id" uuid NOT NULL, "registered_by_id" uuid NOT NULL, "player_id" uuid, "team_id" uuid, "status" "public"."event_registrations_status_enum" NOT NULL DEFAULT 'PENDING', "amount_due" integer NOT NULL DEFAULT '0', "payment_proof_url" character varying(255), "notes" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_953d3b862c2487289a92b2356e9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_9031f1c13e84f085321acbe128" ON "event_registrations"  ("player_id", "event_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_882540e777664358a058521427" ON "event_registrations"  ("team_id", "event_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_ea761c235c9a82473691b229af" ON "event_registrations"  ("event_id", "status") `);
        await queryRunner.query(`ALTER TABLE "organizers" ADD "banner_url" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "organizers" ADD "region_id" bigint`);
        await queryRunner.query(`ALTER TABLE "organizers" ADD "is_verified" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "events" ADD "banner_url" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "events" ADD "region_id" bigint`);
        await queryRunner.query(`ALTER TABLE "teams" ADD "banner_url" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "teams" ADD "region_id" bigint`);
        await queryRunner.query(`ALTER TABLE "teams" ADD "open_sparring" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "teams" ADD "open_recruitment" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`CREATE INDEX "IDX_f4ca3f7c65b4527368253ffd63" ON "organizers"  ("region_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_cc46cd88adb9169830291cc86e" ON "events"  ("region_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_756ea4cb51e26487fc5ac6638c" ON "teams"  ("region_id") `);
        await queryRunner.query(`ALTER TABLE "event_registrations" ADD CONSTRAINT "FK_28b0a253c87a80a4b013c437f7d" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "event_registrations" ADD CONSTRAINT "FK_871cc333ce02169adbda9741815" FOREIGN KEY ("registered_by_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "event_registrations" ADD CONSTRAINT "FK_f885873bd3c3c54a3c2b556aa38" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "event_registrations" ADD CONSTRAINT "FK_ced8f6bb9b5f2d56f595190d153" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "event_registrations" DROP CONSTRAINT "FK_ced8f6bb9b5f2d56f595190d153"`);
        await queryRunner.query(`ALTER TABLE "event_registrations" DROP CONSTRAINT "FK_f885873bd3c3c54a3c2b556aa38"`);
        await queryRunner.query(`ALTER TABLE "event_registrations" DROP CONSTRAINT "FK_871cc333ce02169adbda9741815"`);
        await queryRunner.query(`ALTER TABLE "event_registrations" DROP CONSTRAINT "FK_28b0a253c87a80a4b013c437f7d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_756ea4cb51e26487fc5ac6638c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_cc46cd88adb9169830291cc86e"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f4ca3f7c65b4527368253ffd63"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "open_recruitment"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "open_sparring"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "region_id"`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "banner_url"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "region_id"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "banner_url"`);
        await queryRunner.query(`ALTER TABLE "organizers" DROP COLUMN "is_verified"`);
        await queryRunner.query(`ALTER TABLE "organizers" DROP COLUMN "region_id"`);
        await queryRunner.query(`ALTER TABLE "organizers" DROP COLUMN "banner_url"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ea761c235c9a82473691b229af"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_882540e777664358a058521427"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9031f1c13e84f085321acbe128"`);
        await queryRunner.query(`DROP TABLE "event_registrations"`);
        await queryRunner.query(`DROP TYPE "public"."event_registrations_status_enum"`);
    }

}
