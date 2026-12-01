import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1790499908471 implements MigrationInterface {
    name = 'InitIdentityModule1790499908471'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "players" DROP CONSTRAINT "FK_ecaf0c4aabc76f1a3d1a91ea33c"`);
        await queryRunner.query(`ALTER TABLE "players" DROP CONSTRAINT "FK_d663d0ae9313539e28b9a6b4e05"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2e3a977dc669ef1d775afcc762"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_68aa3376d5bcbe642be36458fa"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ea0b38b84dca664f008d4afe2d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_13d3dcc9311010d3a24d4d2979"`);
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "isCaptain"`);
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "isActive"`);
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "teamId"`);
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "number"`);
        await queryRunner.query(`CREATE TYPE "public"."players_dominantfoot_enum" AS ENUM('LEFT', 'RIGHT', 'BOTH')`);
        await queryRunner.query(`ALTER TABLE "players" ADD "dominantFoot" "public"."players_dominantfoot_enum" NOT NULL DEFAULT 'RIGHT'`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD "number" integer`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD "joinedAt" TIMESTAMP NOT NULL DEFAULT now()`);
        await queryRunner.query(`ALTER TABLE "teams" ADD "logoUrl" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "players" ALTER COLUMN "customerId" DROP NOT NULL`);
        await queryRunner.query(`DROP INDEX "public"."idx_team_player_player_active"`);
        await queryRunner.query(`DROP INDEX "public"."idx_team_player_team_active"`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP CONSTRAINT "uq_player_team"`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP COLUMN "player_id"`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD "player_id" uuid NOT NULL`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP COLUMN "team_id"`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD "team_id" uuid NOT NULL`);
        await queryRunner.query(`ALTER TABLE "players" ALTER COLUMN "customerId" DROP NOT NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_732f53d23376a6dbe1d3229474" ON "players"  ("customerId") WHERE "customerId" IS NOT NULL`);
        await queryRunner.query(`CREATE INDEX "idx_team_player_team_active" ON "team_players"  ("team_id", "is_active") `);
        await queryRunner.query(`CREATE INDEX "idx_team_player_player_active" ON "team_players"  ("player_id", "is_active") `);
        await queryRunner.query(`ALTER TABLE "team_players" ADD CONSTRAINT "uq_player_team" UNIQUE ("player_id", "team_id")`);
        await queryRunner.query(`ALTER TABLE "players" ADD CONSTRAINT "FK_d663d0ae9313539e28b9a6b4e05" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD CONSTRAINT "FK_187fdfeb2ca268cf6b93e89ce12" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD CONSTRAINT "FK_d1c561e231a8067e2f7a403426c" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "team_players" DROP CONSTRAINT "FK_d1c561e231a8067e2f7a403426c"`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP CONSTRAINT "FK_187fdfeb2ca268cf6b93e89ce12"`);
        await queryRunner.query(`ALTER TABLE "players" DROP CONSTRAINT "FK_d663d0ae9313539e28b9a6b4e05"`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP CONSTRAINT "uq_player_team"`);
        await queryRunner.query(`DROP INDEX "public"."idx_team_player_player_active"`);
        await queryRunner.query(`DROP INDEX "public"."idx_team_player_team_active"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_732f53d23376a6dbe1d3229474"`);
        await queryRunner.query(`ALTER TABLE "players" ALTER COLUMN "customerId" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP COLUMN "team_id"`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD "team_id" character varying NOT NULL`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP COLUMN "player_id"`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD "player_id" character varying NOT NULL`);
        await queryRunner.query(`ALTER TABLE "team_players" ADD CONSTRAINT "uq_player_team" UNIQUE ("player_id", "team_id")`);
        await queryRunner.query(`CREATE INDEX "idx_team_player_team_active" ON "team_players" USING btree ("team_id", "is_active") `);
        await queryRunner.query(`CREATE INDEX "idx_team_player_player_active" ON "team_players" USING btree ("player_id", "is_active") `);
        await queryRunner.query(`ALTER TABLE "players" ALTER COLUMN "customerId" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "teams" DROP COLUMN "logoUrl"`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP COLUMN "joinedAt"`);
        await queryRunner.query(`ALTER TABLE "team_players" DROP COLUMN "number"`);
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "dominantFoot"`);
        await queryRunner.query(`DROP TYPE "public"."players_dominantfoot_enum"`);
        await queryRunner.query(`ALTER TABLE "players" ADD "number" integer NOT NULL`);
        await queryRunner.query(`ALTER TABLE "players" ADD "teamId" uuid NOT NULL`);
        await queryRunner.query(`ALTER TABLE "players" ADD "isActive" boolean NOT NULL DEFAULT true`);
        await queryRunner.query(`ALTER TABLE "players" ADD "isCaptain" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`CREATE INDEX "IDX_13d3dcc9311010d3a24d4d2979" ON "players" USING btree ("teamId", "number", "isActive") `);
        await queryRunner.query(`CREATE INDEX "IDX_ea0b38b84dca664f008d4afe2d" ON "players" USING btree ("teamId", "position") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_68aa3376d5bcbe642be36458fa" ON "players" USING btree ("teamId", "customerId") `);
        await queryRunner.query(`CREATE INDEX "IDX_2e3a977dc669ef1d775afcc762" ON "players" USING btree ("isActive", "customerId") `);
        await queryRunner.query(`ALTER TABLE "players" ADD CONSTRAINT "FK_d663d0ae9313539e28b9a6b4e05" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "players" ADD CONSTRAINT "FK_ecaf0c4aabc76f1a3d1a91ea33c" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

}
