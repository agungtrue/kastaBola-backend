import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1794924152459 implements MigrationInterface {
    name = 'InitIdentityModule1794924152459'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "event_standings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "event_id" uuid NOT NULL, "team_id" uuid NOT NULL, "group_name" character varying(50), "played" integer NOT NULL DEFAULT '0', "won" integer NOT NULL DEFAULT '0', "drawn" integer NOT NULL DEFAULT '0', "lost" integer NOT NULL DEFAULT '0', "goals_for" integer NOT NULL DEFAULT '0', "goals_against" integer NOT NULL DEFAULT '0', "goal_difference" integer NOT NULL DEFAULT '0', "points" integer NOT NULL DEFAULT '0', "rank" integer NOT NULL DEFAULT '1', "is_qualified" boolean NOT NULL DEFAULT false, "seed_order" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_a5e2ed3926d0de0d5642b2d621f" UNIQUE ("event_id", "team_id"), CONSTRAINT "PK_41865f29237e6478cd58fc3dfff" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_60827f2e97348fcac4c1a22c01" ON "event_standings"  ("event_id", "rank") `);
        await queryRunner.query(`ALTER TABLE "event_standings" ADD CONSTRAINT "FK_891213df7d9196c899ab665c169" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "event_standings" ADD CONSTRAINT "FK_7b7170e1182a2695731c61f3f45" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "event_standings" DROP CONSTRAINT "FK_7b7170e1182a2695731c61f3f45"`);
        await queryRunner.query(`ALTER TABLE "event_standings" DROP CONSTRAINT "FK_891213df7d9196c899ab665c169"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_60827f2e97348fcac4c1a22c01"`);
        await queryRunner.query(`DROP TABLE "event_standings"`);
    }

}
