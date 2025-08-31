/*
  Warnings:

  - A unique constraint covering the columns `[pageId,title]` on the table `PageSection` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "PageSection_pageId_title_key" ON "public"."PageSection"("pageId", "title");
