import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1789215052841 implements MigrationInterface {
    name = 'InitIdentityModule1789215052841'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "venues" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(150) NOT NULL, "address" text NOT NULL, "city" character varying(100) NOT NULL DEFAULT 'Jakarta', "total_matches_created" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_cb0f885278d12384eb7a81818be" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_venue_matches_count" ON "venues"  ("total_matches_created") `);
        await queryRunner.query(`CREATE TYPE "public"."open_matches_status_enum" AS ENUM('OPEN', 'FULL', 'COMPLETED', 'CANCELLED')`);
        await queryRunner.query(`CREATE TABLE "open_matches" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "host_player_id" character varying NOT NULL, "venue_id" uuid NOT NULL, "match_date" TIMESTAMP NOT NULL, "total_slots" integer NOT NULL, "filled_slots" integer NOT NULL DEFAULT '1', "price_per_slot" numeric(10,2) NOT NULL DEFAULT '0', "status" "public"."open_matches_status_enum" NOT NULL DEFAULT 'OPEN', "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_1730602bac3d3727385de05c53f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_open_matches_venue" ON "open_matches"  ("venue_id") `);
        await queryRunner.query(`CREATE INDEX "idx_open_matches_status_date" ON "open_matches"  ("status", "match_date") `);
        await queryRunner.query(`CREATE TYPE "public"."team_players_role_enum" AS ENUM('CAPTAIN', 'PLAYER', 'GUEST')`);
        await queryRunner.query(`CREATE TABLE "team_players" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "player_id" character varying NOT NULL, "team_id" character varying NOT NULL, "role" "public"."team_players_role_enum" NOT NULL DEFAULT 'PLAYER', "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "uq_player_team" UNIQUE ("player_id", "team_id"), CONSTRAINT "PK_e5cc65b0865477e94f8c08af216" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_team_player_team_active" ON "team_players"  ("team_id", "is_active") `);
        await queryRunner.query(`CREATE INDEX "idx_team_player_player_active" ON "team_players"  ("player_id", "is_active") `);
        await queryRunner.query(`ALTER TABLE "users" ADD "google_id" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "customers" ADD "google_id" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "customers" ADD "mmr" integer NOT NULL DEFAULT '1000'`);
        await queryRunner.query(`ALTER TABLE "customers" ADD "favorite_clubs" jsonb`);
        await queryRunner.query(`CREATE INDEX "IDX_0bd5012aeb82628e07f6a1be53" ON "users"  ("google_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_62d8ce6d49dad65788873021c7" ON "customers"  ("google_id") `);
        await queryRunner.query(`CREATE INDEX "idx_customer_google_id" ON "customers"  ("google_id") `);
        await queryRunner.query(`CREATE INDEX "idx_customer_mmr_desc" ON "customers"  ("mmr") `);
        await queryRunner.query(`ALTER TABLE "open_matches" ADD CONSTRAINT "FK_59f1b782ddc55b9f3a55dea35d2" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "open_matches" DROP CONSTRAINT "FK_59f1b782ddc55b9f3a55dea35d2"`);
        await queryRunner.query(`DROP INDEX "public"."idx_customer_mmr_desc"`);
        await queryRunner.query(`DROP INDEX "public"."idx_customer_google_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_62d8ce6d49dad65788873021c7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0bd5012aeb82628e07f6a1be53"`);
        await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "favorite_clubs"`);
        await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "mmr"`);
        await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "google_id"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "google_id"`);
        await queryRunner.query(`DROP INDEX "public"."idx_team_player_player_active"`);
        await queryRunner.query(`DROP INDEX "public"."idx_team_player_team_active"`);
        await queryRunner.query(`DROP TABLE "team_players"`);
        await queryRunner.query(`DROP TYPE "public"."team_players_role_enum"`);
        await queryRunner.query(`DROP INDEX "public"."idx_open_matches_status_date"`);
        await queryRunner.query(`DROP INDEX "public"."idx_open_matches_venue"`);
        await queryRunner.query(`DROP TABLE "open_matches"`);
        await queryRunner.query(`DROP TYPE "public"."open_matches_status_enum"`);
        await queryRunner.query(`DROP INDEX "public"."idx_venue_matches_count"`);
        await queryRunner.query(`DROP TABLE "venues"`);
    }

}
