import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1795256160838 implements MigrationInterface {
    name = 'InitIdentityModule1795256160838'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_de3ff16c2312ac855deceba24d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0a80a54b990336b64e63b5a9fb"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b3eea58b48d5ebd02beaab789b"`);
        await queryRunner.query(`ALTER TYPE "public"."events_status_enum" ADD VALUE 'LIVE'`);
        await queryRunner.query(`CREATE INDEX "IDX_de3ff16c2312ac855deceba24d" ON "events"  ("eventDate", "status") `);
        await queryRunner.query(`CREATE INDEX "IDX_0a80a54b990336b64e63b5a9fb" ON "events"  ("organizerId", "status") `);
        await queryRunner.query(`CREATE INDEX "IDX_b3eea58b48d5ebd02beaab789b" ON "events"  ("createdById", "status") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_b3eea58b48d5ebd02beaab789b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0a80a54b990336b64e63b5a9fb"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_de3ff16c2312ac855deceba24d"`);
        await queryRunner.query(`CREATE TYPE "public"."events_status_enum_old" AS ENUM('DRAFT', 'PUBLISHED', 'ONGOING', 'COMPLETED', 'CANCELLED')`);
        await queryRunner.query(`ALTER TABLE "events" ALTER COLUMN "status" TYPE "public"."events_status_enum_old" USING "status"::"text"::"public"."events_status_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."events_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."events_status_enum_old" RENAME TO "events_status_enum"`);
        await queryRunner.query(`CREATE INDEX "IDX_b3eea58b48d5ebd02beaab789b" ON "events" USING btree ("status", "createdById") `);
        await queryRunner.query(`CREATE INDEX "IDX_0a80a54b990336b64e63b5a9fb" ON "events" USING btree ("organizerId", "status") `);
        await queryRunner.query(`CREATE INDEX "IDX_de3ff16c2312ac855deceba24d" ON "events" USING btree ("status", "eventDate") `);
    }

}
