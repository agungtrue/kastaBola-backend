import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1798461542931 implements MigrationInterface {
    name = 'InitIdentityModule1798461542931'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."open_match_squad_members_position_enum" AS ENUM('GK', 'DF', 'MF', 'FW')`);
        await queryRunner.query(`CREATE TABLE "open_match_squad_members" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "event_id" uuid NOT NULL, "squad_id" uuid NOT NULL, "registration_id" uuid NOT NULL, "player_id" uuid NOT NULL, "position" "public"."open_match_squad_members_position_enum", "is_captain" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_0af97e2f3ba8e175a695ea8da3c" UNIQUE ("event_id", "player_id"), CONSTRAINT "PK_91294b8f1b8413acfced02891e2" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_67b0caf8933805dd2c34e99895" ON "open_match_squad_members"  ("event_id", "squad_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_c73f44a44ad0d5cd2cb1a34bfb" ON "open_match_squad_members"  ("squad_id") `);
        await queryRunner.query(`CREATE TABLE "open_match_squads" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "event_id" uuid NOT NULL, "name" character varying(60) NOT NULL, "color" character varying(20), "sort_order" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_46fb27ba53c619950b7fc63a0c0" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_60d1976fc5ce6e589abc4ea7c5" ON "open_match_squads"  ("event_id", "sort_order") `);
        await queryRunner.query(`ALTER TABLE "matches" ADD "home_squad_id" uuid`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "away_squad_id" uuid`);
        await queryRunner.query(`ALTER TABLE "match_lineups" ADD "squad_id" uuid`);
        await queryRunner.query(`ALTER TABLE "match_lineups" DROP CONSTRAINT "FK_93e7a302dbdebcd24ef4c7ff981"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4a465608651fe2766b1fff6d79"`);
        await queryRunner.query(`ALTER TABLE "match_lineups" ALTER COLUMN "teamId" DROP NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_718628e6e1a91095529bde15b7" ON "match_lineups"  ("matchId", "squad_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_4a465608651fe2766b1fff6d79" ON "match_lineups"  ("matchId", "teamId") `);
        await queryRunner.query(`ALTER TABLE "open_match_squad_members" ADD CONSTRAINT "FK_35c793ec194c1c5a4819cb46e9a" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "open_match_squad_members" ADD CONSTRAINT "FK_c73f44a44ad0d5cd2cb1a34bfb9" FOREIGN KEY ("squad_id") REFERENCES "open_match_squads"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "open_match_squad_members" ADD CONSTRAINT "FK_4f75afcfa28efeb4a944efb9acb" FOREIGN KEY ("registration_id") REFERENCES "event_registrations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "open_match_squad_members" ADD CONSTRAINT "FK_7cb5c3844210be459b0f513e28c" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "open_match_squads" ADD CONSTRAINT "FK_f2fd0327a7f332032d1da3b35ce" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "matches" ADD CONSTRAINT "FK_2152470450a9e597405c0136fb5" FOREIGN KEY ("home_squad_id") REFERENCES "open_match_squads"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "matches" ADD CONSTRAINT "FK_b66da573ce11466c41732e21c98" FOREIGN KEY ("away_squad_id") REFERENCES "open_match_squads"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "match_lineups" ADD CONSTRAINT "FK_93e7a302dbdebcd24ef4c7ff981" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "match_lineups" ADD CONSTRAINT "FK_4c141b06419db840c6087ba944e" FOREIGN KEY ("squad_id") REFERENCES "open_match_squads"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "match_lineups" DROP CONSTRAINT "FK_4c141b06419db840c6087ba944e"`);
        await queryRunner.query(`ALTER TABLE "match_lineups" DROP CONSTRAINT "FK_93e7a302dbdebcd24ef4c7ff981"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP CONSTRAINT "FK_b66da573ce11466c41732e21c98"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP CONSTRAINT "FK_2152470450a9e597405c0136fb5"`);
        await queryRunner.query(`ALTER TABLE "open_match_squads" DROP CONSTRAINT "FK_f2fd0327a7f332032d1da3b35ce"`);
        await queryRunner.query(`ALTER TABLE "open_match_squad_members" DROP CONSTRAINT "FK_7cb5c3844210be459b0f513e28c"`);
        await queryRunner.query(`ALTER TABLE "open_match_squad_members" DROP CONSTRAINT "FK_4f75afcfa28efeb4a944efb9acb"`);
        await queryRunner.query(`ALTER TABLE "open_match_squad_members" DROP CONSTRAINT "FK_c73f44a44ad0d5cd2cb1a34bfb9"`);
        await queryRunner.query(`ALTER TABLE "open_match_squad_members" DROP CONSTRAINT "FK_35c793ec194c1c5a4819cb46e9a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4a465608651fe2766b1fff6d79"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_718628e6e1a91095529bde15b7"`);
        await queryRunner.query(`ALTER TABLE "match_lineups" ALTER COLUMN "teamId" SET NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_4a465608651fe2766b1fff6d79" ON "match_lineups" USING btree ("matchId", "teamId") `);
        await queryRunner.query(`ALTER TABLE "match_lineups" ADD CONSTRAINT "FK_93e7a302dbdebcd24ef4c7ff981" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "match_lineups" DROP COLUMN "squad_id"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "away_squad_id"`);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "home_squad_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_60d1976fc5ce6e589abc4ea7c5"`);
        await queryRunner.query(`DROP TABLE "open_match_squads"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c73f44a44ad0d5cd2cb1a34bfb"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_67b0caf8933805dd2c34e99895"`);
        await queryRunner.query(`DROP TABLE "open_match_squad_members"`);
        await queryRunner.query(`DROP TYPE "public"."open_match_squad_members_position_enum"`);
    }

}
