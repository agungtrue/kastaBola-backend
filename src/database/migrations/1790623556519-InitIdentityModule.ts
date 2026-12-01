import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1790623556519 implements MigrationInterface {
    name = 'InitIdentityModule1790623556519'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "events" DROP CONSTRAINT "FK_1024d476207981d1c72232cf3ca"`);
        await queryRunner.query(`ALTER TABLE "events" ADD "createdById" uuid NOT NULL`);
        await queryRunner.query(`ALTER TABLE "matches" ADD "eventId" uuid`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0a80a54b990336b64e63b5a9fb"`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "organizerId" DROP NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_0a80a54b990336b64e63b5a9fb" ON "events"  ("organizerId", "status") `);
        await queryRunner.query(`CREATE INDEX "IDX_b3eea58b48d5ebd02beaab789b" ON "events"  ("createdById", "status") `);
        await queryRunner.query(`ALTER TABLE "events" ADD CONSTRAINT "FK_1024d476207981d1c72232cf3ca" FOREIGN KEY ("organizerId") REFERENCES "organizers"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "events" ADD CONSTRAINT "FK_2fb864f37ad210f4295a09b684d" FOREIGN KEY ("createdById") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "matches" ADD CONSTRAINT "FK_8ddca333705212c040b3c5a9329" FOREIGN KEY ("eventId") REFERENCES "events"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "matches" DROP CONSTRAINT "FK_8ddca333705212c040b3c5a9329"`);
        await queryRunner.query(`ALTER TABLE "events" DROP CONSTRAINT "FK_2fb864f37ad210f4295a09b684d"`);
        await queryRunner.query(`ALTER TABLE "events" DROP CONSTRAINT "FK_1024d476207981d1c72232cf3ca"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b3eea58b48d5ebd02beaab789b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0a80a54b990336b64e63b5a9fb"`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "organizerId" SET NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_0a80a54b990336b64e63b5a9fb" ON "events" USING btree ("organizerId", "status") `);
        await queryRunner.query(`ALTER TABLE "matches" DROP COLUMN "eventId"`);
        await queryRunner.query(`ALTER TABLE "events" DROP COLUMN "createdById"`);
        await queryRunner.query(`ALTER TABLE "events" ADD CONSTRAINT "FK_1024d476207981d1c72232cf3ca" FOREIGN KEY ("organizerId") REFERENCES "organizers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

}
