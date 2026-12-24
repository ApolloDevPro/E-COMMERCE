export const BANNER_TYPES = ["OFFER", "NEW_ARRIVALS", "FEATURED_CATEGORIES"] as const;
export type BannerType = (typeof BANNER_TYPES)[number];

export const BANNER_THEMES = ["orange", "slate", "emerald", "rose", "violet", "amber"] as const;
export type BannerTheme = (typeof BANNER_THEMES)[number];

export const MAX_ACTIVE_BANNERS = 5;
export const MIN_ACTIVE_BANNERS = 3;
export const HERO_AUTOPLAY_MS = 6000;

export const BANNER_TYPE_LABELS: Record<BannerType, string> = {
  OFFER: "Special offers",
  NEW_ARRIVALS: "New arrivals",
  FEATURED_CATEGORIES: "Featured categories",
};

export type BannerWindow = {
  isActive: boolean;
  startsAt: Date | string;
  endsAt: Date | string;
};

export type BannerStatus = "LIVE" | "SCHEDULED" | "EXPIRED" | "INACTIVE";

export function toMillis(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

export function isBannerVisible(banner: BannerWindow, now: Date = new Date()): boolean {
  const current = now.getTime();
  return (
    banner.isActive &&
    toMillis(banner.startsAt) <= current &&
    toMillis(banner.endsAt) >= current
  );
}

export function bannerStatus(banner: BannerWindow, now: Date = new Date()): BannerStatus {
  const current = now.getTime();
  if (toMillis(banner.endsAt) < current) return "EXPIRED";
  if (!banner.isActive) return "INACTIVE";
  if (toMillis(banner.startsAt) > current) return "SCHEDULED";
  return "LIVE";
}

export function computeCtrPercent(impressions: number, clicks: number): number {
  if (!impressions || impressions <= 0) return 0;
  const safeClicks = Math.max(0, clicks);
  return Math.round((safeClicks / impressions) * 1000) / 10;
}

export function activeBannerLimitReached(activeCount: number, excludingSelf = false): boolean {
  return (excludingSelf ? activeCount - 1 : activeCount) >= MAX_ACTIVE_BANNERS;
}
