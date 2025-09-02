/*
  Warnings:

  - You are about to drop the column `locationId` on the `Location` table. All the data in the column will be lost.
  - Added the required column `coordinates` to the `Location` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "public"."Location" DROP COLUMN "locationId",
ADD COLUMN     "coordinates" geometry(Point, 4326) NOT NULL;
