import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1796741906356 implements MigrationInterface {
    name = 'InitIdentityModule1796741906356'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "players" ADD "primaryTeamId" uuid`);
        await queryRunner.query(`ALTER TABLE "players" ADD CONSTRAINT "FK_2259c584c247f04fcdf6fef5e19" FOREIGN KEY ("primaryTeamId") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "players" DROP CONSTRAINT "FK_2259c584c247f04fcdf6fef5e19"`);
        await queryRunner.query(`ALTER TABLE "players" DROP COLUMN "primaryTeamId"`);
    }

}
