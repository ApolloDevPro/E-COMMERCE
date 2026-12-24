-- CreateEnum
CREATE TYPE "BannerType" AS ENUM ('OFFER', 'NEW_ARRIVALS', 'FEATURED_CATEGORIES');

-- CreateTable
CREATE TABLE "Banner" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "eyebrow" TEXT,
    "offerText" TEXT,
    "discountPercent" INTEGER,
    "type" "BannerType" NOT NULL DEFAULT 'OFFER',
    "theme" TEXT NOT NULL DEFAULT 'orange',
    "imageDesktopUrl" TEXT NOT NULL,
    "imageMobileUrl" TEXT,
    "imageAlt" TEXT,
    "ctaLabel" TEXT NOT NULL,
    "ctaUrl" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "countdownEnabled" BOOLEAN NOT NULL DEFAULT false,
    "impressionCount" INTEGER NOT NULL DEFAULT 0,
    "clickCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Banner_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Banner_isActive_startsAt_endsAt_displayOrder_idx" ON "Banner"("isActive", "startsAt", "endsAt", "displayOrder");
