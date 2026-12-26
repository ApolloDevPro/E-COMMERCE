import { z } from "zod";
import type { Banner } from "@prisma/client";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  BANNER_THEMES,
  BANNER_TYPES,
  MAX_ACTIVE_BANNERS,
  bannerStatus,
  computeCtrPercent,
  isBannerVisible,
  toMillis,
} from "@/lib/banners";

function ctaUrlSchema() {
  return z
    .string()
    .trim()
    .min(1, "Destination is required")
    .max(500)
    .refine(
      (value) => value.startsWith("/") || /^https?:\/\//i.test(value),
      "Destination must be an internal path (e.g. /deals) or an http(s) URL",
    );
}

function imageUrlSchema() {
  return z
    .string()
    .trim()
    .min(1, "Image is required")
    .max(1000)
    .refine(
      (value) =>
        value.startsWith("/") || /^https?:\/\//i.test(value),
      "Image must be an uploaded path or an http(s) URL",
    );
}

const baseBannerSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(120),
  subtitle: z.string().trim().max(400).optional().nullable(),
  eyebrow: z.string().trim().max(60).optional().nullable(),
  offerText: z.string().trim().max(160).optional().nullable(),
  discountPercent: z.coerce.number().int().min(1).max(95).optional().nullable(),
  type: z.enum(BANNER_TYPES).default("OFFER"),
  theme: z.enum(BANNER_THEMES).default("orange"),
  imageDesktopUrl: imageUrlSchema(),
  imageMobileUrl: z.union([imageUrlSchema(), z.literal(""), z.null()]).optional(),
  imageAlt: z.string().trim().max(200).optional().nullable(),
  ctaLabel: z.string().trim().min(2, "CTA label is required").max(40),
  ctaUrl: ctaUrlSchema(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  isActive: z.boolean().default(true),
  displayOrder: z.coerce.number().int().min(0).max(999).default(0),
  countdownEnabled: z.boolean().default(false),
});

export const bannerCreateSchema = baseBannerSchema.refine(
  (data) => data.endsAt.getTime() > data.startsAt.getTime(),
  { message: "End date must be after the start date", path: ["endsAt"] },
);

export const bannerUpdateSchema = baseBannerSchema.partial();

export type BannerCreateInput = z.infer<typeof bannerCreateSchema>;
export type BannerUpdateInput = z.infer<typeof bannerUpdateSchema>;

function normalizeOptionalUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function validateWindow(start: Date, end: Date, isActive: boolean, now: Date): void {
  if (end.getTime() <= start.getTime()) {
    throw new AppError(
      "End date must be after the start date",
      422,
      "INVALID_BANNER_WINDOW",
    );
  }
  if (isActive && end.getTime() <= now.getTime()) {
    throw new AppError(
      "An active banner cannot have an end date in the past",
      422,
      "BANNER_ALREADY_EXPIRED",
    );
  }
}

async function assertActiveLimit(isActive: boolean, excludeId: string | undefined) {
  if (!isActive) return;
  const active = await prisma.banner.count({ where: { isActive: true } });
  const effective = excludeId ? active - 1 : active;
  if (effective >= MAX_ACTIVE_BANNERS) {
    throw new AppError(
      `A maximum of ${MAX_ACTIVE_BANNERS} banners can be active at once. Deactivate another banner first.`,
      409,
      "BANNER_LIMIT_REACHED",
    );
  }
}

export function serializePublicBanner(banner: Banner) {
  const now = new Date();
  const live = isBannerVisible(banner, now);
  return {
    id: banner.id,
    type: banner.type,
    title: banner.title,
    subtitle: banner.subtitle,
    eyebrow: banner.eyebrow,
    offerText: live ? banner.offerText : null,
    discountPercent: live ? banner.discountPercent : null,
    theme: banner.theme,
    imageDesktopUrl: banner.imageDesktopUrl,
    imageMobileUrl: banner.imageMobileUrl,
    imageAlt: banner.imageAlt,
    ctaLabel: banner.ctaLabel,
    ctaUrl: banner.ctaUrl,
    startsAt: banner.startsAt.toISOString(),
    endsAt: banner.endsAt.toISOString(),
    countdownEnabled: banner.countdownEnabled,
    displayOrder: banner.displayOrder,
    serverTime: now.toISOString(),
  };
}

export function serializeAdminBanner(banner: Banner, now: Date = new Date()) {
  return {
    id: banner.id,
    type: banner.type,
    title: banner.title,
    subtitle: banner.subtitle,
    eyebrow: banner.eyebrow,
    offerText: banner.offerText,
    discountPercent: banner.discountPercent,
    theme: banner.theme,
    imageDesktopUrl: banner.imageDesktopUrl,
    imageMobileUrl: banner.imageMobileUrl,
    imageAlt: banner.imageAlt,
    ctaLabel: banner.ctaLabel,
    ctaUrl: banner.ctaUrl,
    startsAt: banner.startsAt.toISOString(),
    endsAt: banner.endsAt.toISOString(),
    isActive: banner.isActive,
    displayOrder: banner.displayOrder,
    countdownEnabled: banner.countdownEnabled,
    impressions: banner.impressionCount,
    clicks: banner.clickCount,
    ctr: computeCtrPercent(banner.impressionCount, banner.clickCount),
    status: bannerStatus(banner, now),
    createdAt: banner.createdAt.toISOString(),
    updatedAt: banner.updatedAt.toISOString(),
  };
}

export async function listPublicBanners(now: Date = new Date()) {
  const banners = await prisma.banner.findMany({
    where: {
      isActive: true,
      startsAt: { lte: now },
      endsAt: { gte: now },
    },
    orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
    take: MAX_ACTIVE_BANNERS,
  });
  return {
    banners: banners.map(serializePublicBanner),
    serverTime: now.toISOString(),
    autoplayMs: 6000,
  };
}

export async function listAdminBanners() {
  const banners = await prisma.banner.findMany({
    orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
  });
  const now = new Date();
  const items = banners.map((banner) => serializeAdminBanner(banner, now));
  const activeCount = items.filter((b) => b.isActive).length;
  return {
    banners: items,
    activeCount,
    maxActive: MAX_ACTIVE_BANNERS,
    serverTime: now.toISOString(),
  };
}

export async function getAdminBanner(id: string) {
  const banner = await prisma.banner.findUnique({ where: { id } });
  if (!banner) throw new AppError("Banner not found", 404, "BANNER_NOT_FOUND");
  return serializeAdminBanner(banner);
}

export async function createBanner(input: BannerCreateInput) {
  const now = new Date();
  validateWindow(input.startsAt, input.endsAt, input.isActive, now);
  await assertActiveLimit(input.isActive, undefined);
  const banner = await prisma.banner.create({
    data: {
      title: input.title,
      subtitle: normalizeOptionalText(input.subtitle),
      eyebrow: normalizeOptionalText(input.eyebrow),
      offerText: normalizeOptionalText(input.offerText),
      discountPercent: input.discountPercent ?? null,
      type: input.type,
      theme: input.theme,
      imageDesktopUrl: input.imageDesktopUrl,
      imageMobileUrl: normalizeOptionalUrl(input.imageMobileUrl),
      imageAlt: normalizeOptionalText(input.imageAlt),
      ctaLabel: input.ctaLabel,
      ctaUrl: input.ctaUrl,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      isActive: input.isActive,
      displayOrder: input.displayOrder,
      countdownEnabled: input.countdownEnabled,
    },
  });
  return serializeAdminBanner(banner, now);
}

export async function updateBanner(id: string, input: BannerUpdateInput) {
  const existing = await prisma.banner.findUnique({ where: { id } });
  if (!existing) throw new AppError("Banner not found", 404, "BANNER_NOT_FOUND");

  const now = new Date();
  const next = {
    title: input.title ?? existing.title,
    subtitle: input.subtitle !== undefined ? normalizeOptionalText(input.subtitle) : existing.subtitle,
    eyebrow: input.eyebrow !== undefined ? normalizeOptionalText(input.eyebrow) : existing.eyebrow,
    offerText: input.offerText !== undefined ? normalizeOptionalText(input.offerText) : existing.offerText,
    discountPercent:
      input.discountPercent !== undefined ? (input.discountPercent ?? null) : existing.discountPercent,
    type: input.type ?? existing.type,
    theme: input.theme ?? existing.theme,
    imageDesktopUrl: input.imageDesktopUrl ?? existing.imageDesktopUrl,
    imageMobileUrl:
      input.imageMobileUrl !== undefined
        ? normalizeOptionalUrl(input.imageMobileUrl)
        : existing.imageMobileUrl,
    imageAlt: input.imageAlt !== undefined ? normalizeOptionalText(input.imageAlt) : existing.imageAlt,
    ctaLabel: input.ctaLabel ?? existing.ctaLabel,
    ctaUrl: input.ctaUrl ?? existing.ctaUrl,
    startsAt: input.startsAt ?? existing.startsAt,
    endsAt: input.endsAt ?? existing.endsAt,
    isActive: input.isActive ?? existing.isActive,
    displayOrder: input.displayOrder ?? existing.displayOrder,
    countdownEnabled: input.countdownEnabled ?? existing.countdownEnabled,
  };

  validateWindow(next.startsAt, next.endsAt, next.isActive, now);
  if (next.isActive) {
    await assertActiveLimit(true, existing.isActive ? id : undefined);
  }

  const banner = await prisma.banner.update({ where: { id }, data: next });
  return serializeAdminBanner(banner, now);
}

export async function deleteBanner(id: string) {
  const existing = await prisma.banner.findUnique({ where: { id } });
  if (!existing) throw new AppError("Banner not found", 404, "BANNER_NOT_FOUND");
  await prisma.banner.delete({ where: { id } });
  return { message: "Banner deleted" };
}

export async function trackBannerImpression(id: string) {
  const banner = await prisma.banner.findUnique({ where: { id } });
  if (!banner) throw new AppError("Banner not found", 404, "BANNER_NOT_FOUND");
  const now = new Date();
  if (!isBannerVisible(banner, now)) {
    throw new AppError("This promotion is no longer active", 410, "BANNER_EXPIRED");
  }
  await prisma.banner.update({
    where: { id },
    data: { impressionCount: { increment: 1 } },
  });
  return { tracked: true };
}

export async function trackBannerClick(id: string) {
  const banner = await prisma.banner.findUnique({ where: { id } });
  if (!banner) throw new AppError("Banner not found", 404, "BANNER_NOT_FOUND");
  const now = new Date();
  if (!isBannerVisible(banner, now)) {
    throw new AppError("This promotion is no longer active", 410, "BANNER_EXPIRED");
  }
  if (toMillis(banner.endsAt) <= now.getTime()) {
    throw new AppError("This promotion is no longer active", 410, "BANNER_EXPIRED");
  }
  await prisma.banner.update({
    where: { id },
    data: { clickCount: { increment: 1 } },
  });
  return { url: banner.ctaUrl };
}
