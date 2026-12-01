import { MigrationInterface, QueryRunner } from "typeorm";

export class InitIdentityModule1789295862643 implements MigrationInterface {
    name = 'InitIdentityModule1789295862643'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."events_eventtype_enum" AS ENUM('OPEN_MATCH', 'MINI_LEAGUE', 'SPARING_HOST')`);
        await queryRunner.query(`CREATE TYPE "public"."events_status_enum" AS ENUM('DRAFT', 'PUBLISHED', 'ONGOING', 'COMPLETED', 'CANCELLED')`);
        await queryRunner.query(`CREATE TABLE "events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "organizerId" uuid NOT NULL, "title" character varying(150) NOT NULL, "eventType" "public"."events_eventtype_enum" NOT NULL DEFAULT 'OPEN_MATCH', "status" "public"."events_status_enum" NOT NULL DEFAULT 'PUBLISHED', "venueName" character varying(150) NOT NULL, "address" text, "eventDate" TIMESTAMP NOT NULL, "pricePerSlot" integer NOT NULL DEFAULT '0', "maxSlots" integer NOT NULL DEFAULT '14', "filledSlots" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_40731c7151fe4be3116e45ddf73" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_de3ff16c2312ac855deceba24d" ON "events"  ("eventDate", "status") `);
        await queryRunner.query(`CREATE INDEX "IDX_0a80a54b990336b64e63b5a9fb" ON "events"  ("organizerId", "status") `);
        await queryRunner.query(`CREATE TABLE "organizers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "ownerId" uuid NOT NULL, "name" character varying(120) NOT NULL, "slug" character varying(140) NOT NULL, "logoUrl" character varying(255), "description" text, "bank_account_info" jsonb, "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_c5c481e7875453b0fbabcca4fda" UNIQUE ("slug"), CONSTRAINT "PK_cd09a9a73ad3bf8e3c0a22dfb49" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_401a531dce26a00157f08b594c" ON "organizers"  ("ownerId", "isActive") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_c5c481e7875453b0fbabcca4fd" ON "organizers"  ("slug") `);
        await queryRunner.query(`ALTER TYPE "public"."customers_role_enum" ADD VALUE 'ORGANIZER'`);
        await queryRunner.query(`ALTER TABLE "events" ADD CONSTRAINT "FK_1024d476207981d1c72232cf3ca" FOREIGN KEY ("organizerId") REFERENCES "organizers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "organizers" ADD CONSTRAINT "FK_e1d27aace30e56ca03896b30e7c" FOREIGN KEY ("ownerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "organizers" DROP CONSTRAINT "FK_e1d27aace30e56ca03896b30e7c"`);
        await queryRunner.query(`ALTER TABLE "events" DROP CONSTRAINT "FK_1024d476207981d1c72232cf3ca"`);
        await queryRunner.query(`CREATE TYPE "public"."customers_role_enum_old" AS ENUM('PLAYER', 'MANAGER', 'OFFICIAL', 'CAPTAIN', 'REFEREE', 'VENUE_OWNER')`);
        await queryRunner.query(`ALTER TABLE "customers" ALTER COLUMN "role" TYPE "public"."customers_role_enum_old" USING "role"::"text"::"public"."customers_role_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."customers_role_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."customers_role_enum_old" RENAME TO "customers_role_enum"`);
        await queryRunner.query(`CREATE TYPE "public"."customers_role_enum_old" AS ENUM('PLAYER', 'MANAGER', 'OFFICIAL', 'CAPTAIN', 'REFEREE', 'VENUE_OWNER')`);
        await queryRunner.query(`ALTER TABLE "customers" ALTER COLUMN "role" TYPE "public"."customers_role_enum_old" USING "role"::"text"::"public"."customers_role_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."customers_role_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."customers_role_enum_old" RENAME TO "customers_role_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c5c481e7875453b0fbabcca4fd"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_401a531dce26a00157f08b594c"`);
        await queryRunner.query(`DROP TABLE "organizers"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0a80a54b990336b64e63b5a9fb"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_de3ff16c2312ac855deceba24d"`);
        await queryRunner.query(`DROP TABLE "events"`);
        await queryRunner.query(`DROP TYPE "public"."events_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."events_eventtype_enum"`);
    }

}
