/*
  Warnings:

  - Added the required column `type` to the `Location` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "public"."LocationType" AS ENUM ('COUNTRY', 'STATE', 'CITY', 'DISTRICT', 'PLACE', 'BEACH', 'LANDMARK');

-- AlterTable
ALTER TABLE "public"."Location" ADD COLUMN     "type" "public"."LocationType" NOT NULL;
