import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeBannerLimitReached,
  bannerStatus,
  computeCtrPercent,
  isBannerVisible,
} from "../src/lib/banners.ts";

const NOW = new Date("2026-12-24T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;

test("isBannerVisible only accepts active banners inside their date window", () => {
  assert.equal(
    isBannerVisible({ isActive: true, startsAt: new Date(NOW.getTime() - HOUR), endsAt: new Date(NOW.getTime() + HOUR) }, NOW),
    true,
  );
  assert.equal(
    isBannerVisible({ isActive: false, startsAt: new Date(NOW.getTime() - HOUR), endsAt: new Date(NOW.getTime() + HOUR) }, NOW),
    false,
  );
  assert.equal(
    isBannerVisible({ isActive: true, startsAt: new Date(NOW.getTime() + HOUR), endsAt: new Date(NOW.getTime() + 2 * HOUR) }, NOW),
    false,
  );
  assert.equal(
    isBannerVisible({ isActive: true, startsAt: new Date(NOW.getTime() - 2 * HOUR), endsAt: new Date(NOW.getTime() - 1) }, NOW),
    false,
  );
});

test("bannerStatus classifies inactive, expired, scheduled and live banners", () => {
  assert.equal(bannerStatus({ isActive: false, startsAt: new Date(NOW.getTime() - HOUR), endsAt: new Date(NOW.getTime() + HOUR) }, NOW), "INACTIVE");
  assert.equal(bannerStatus({ isActive: true, startsAt: new Date(NOW.getTime() - 2 * HOUR), endsAt: new Date(NOW.getTime() - HOUR) }, NOW), "EXPIRED");
  assert.equal(bannerStatus({ isActive: false, startsAt: new Date(NOW.getTime() - 2 * HOUR), endsAt: new Date(NOW.getTime() - HOUR) }, NOW), "EXPIRED");
  assert.equal(bannerStatus({ isActive: true, startsAt: new Date(NOW.getTime() + HOUR), endsAt: new Date(NOW.getTime() + 2 * HOUR) }, NOW), "SCHEDULED");
  assert.equal(bannerStatus({ isActive: true, startsAt: new Date(NOW.getTime() - HOUR), endsAt: new Date(NOW.getTime() + HOUR) }, NOW), "LIVE");
});

test("computeCtrPercent returns one decimal place and handles zero impressions", () => {
  assert.equal(computeCtrPercent(0, 0), 0);
  assert.equal(computeCtrPercent(0, 5), 0);
  assert.equal(computeCtrPercent(200, 50), 25);
  assert.equal(computeCtrPercent(3, 1), 33.3);
  assert.equal(computeCtrPercent(1000, -4), 0);
});

test("activeBannerLimitReached enforces the five banner cap", () => {
  assert.equal(activeBannerLimitReached(4), false);
  assert.equal(activeBannerLimitReached(5), true);
  assert.equal(activeBannerLimitReached(5, true), false);
  assert.equal(activeBannerLimitReached(6, true), true);
});
