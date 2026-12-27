import { z } from "zod";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { invalidateCatalogCache } from "@/lib/cache";
import { notify, notifyAdmins } from "@/lib/services/notifications";

export const submitReviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional().nullable(),
  body: z.string().trim().min(3, "Write a short review").max(3000),
  images: z.array(z.string().trim().max(600)).max(5).optional().default([]),
  videos: z.array(z.string().trim().max(600)).max(2).optional().default([]),
});

const PURCHASED_STATUSES = ["DELIVERED", "COMPLETED", "RETURN_REQUESTED", "RETURNED"] as const;

export async function hasPurchasedProduct(userId: string, productId: string) {
  const match = await prisma.orderItem.findFirst({
    where: {
      productId,
      order: {
        userId,
        status: { in: [...PURCHASED_STATUSES] },
      },
    },
    select: { id: true },
  });
  return Boolean(match);
}

export async function submitReview(
  userId: string,
  slug: string,
  input: z.infer<typeof submitReviewSchema>,
) {
  const product = await prisma.product.findUnique({
    where: { slug },
    select: { id: true, name: true, slug: true },
  });
  if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");

  const existing = await prisma.review.findUnique({
    where: { productId_userId: { productId: product.id, userId } },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(
      "You have already reviewed this product. Your review can be edited from your account.",
      409,
      "REVIEW_EXISTS",
    );
  }

  const verifiedPurchase = await hasPurchasedProduct(userId, product.id);

  const review = await prisma.review.create({
    data: {
      productId: product.id,
      userId,
      rating: input.rating,
      title: input.title || null,
      body: input.body,
      images: input.images ?? [],
      videos: input.videos ?? [],
      verifiedPurchase,
      status: verifiedPurchase ? "PENDING" : "PENDING",
    },
    select: { id: true, status: true, verifiedPurchase: true, createdAt: true },
  });

  await writeAudit({
    userId,
    action: "review_submitted",
    entityType: "Review",
    entityId: review.id,
    metadata: { productId: product.id, rating: input.rating, verifiedPurchase },
  });
  await notifyAdmins({
    category: "support",
    type: "REVIEW_PENDING",
    title: "New product review awaiting moderation",
    body: `${product.name}: ${input.rating}-star review submitted${
      verifiedPurchase ? " (verified purchase)" : ""
    }.`,
    data: { reviewId: review.id, productId: product.id },
  });
  return review;
}

export async function updateOwnReview(
  userId: string,
  reviewId: string,
  input: Partial<z.infer<typeof submitReviewSchema>>,
) {
  const existing = await prisma.review.findUnique({
    where: { id: reviewId },
    include: { product: { select: { name: true } } },
  });
  if (!existing) throw new AppError("Review not found", 404, "REVIEW_NOT_FOUND");
  if (existing.userId !== userId) {
    throw new AppError("You can only edit your own review", 403, "FORBIDDEN");
  }
  const updated = await prisma.review.update({
    where: { id: reviewId },
    data: {
      ...(input.rating !== undefined ? { rating: input.rating } : {}),
      ...(input.title !== undefined ? { title: input.title || null } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(input.images !== undefined ? { images: input.images } : {}),
      ...(input.videos !== undefined ? { videos: input.videos } : {}),
      status: "PENDING",
    },
    select: { id: true, status: true },
  });
  await writeAudit({
    userId,
    action: "review_edited",
    entityType: "Review",
    entityId: reviewId,
    metadata: { productId: existing.productId },
  });
  return updated;
}

export async function listMyReviews(userId: string) {
  const reviews = await prisma.review.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { product: { select: { id: true, name: true, slug: true } } },
  });
  return reviews.map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    images: r.images,
    videos: r.videos,
    status: r.status,
    verifiedPurchase: r.verifiedPurchase,
    helpfulCount: r.helpfulCount,
    adminReply: r.adminReply,
    product: r.product,
    createdAt: r.createdAt,
  }));
}

export async function toggleReviewHelpful(userId: string, reviewId: string) {
  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review || review.status !== "APPROVED") {
    throw new AppError("Review not found", 404, "REVIEW_NOT_FOUND");
  }
  const existing = await prisma.reviewHelpful.findUnique({
    where: { reviewId_userId: { reviewId, userId } },
  });
  if (existing) {
    await prisma.$transaction([
      prisma.reviewHelpful.delete({ where: { reviewId_userId: { reviewId, userId } } }),
      prisma.review.update({
        where: { id: reviewId },
        data: { helpfulCount: { decrement: 1 } },
      }),
    ]);
    const fresh = await prisma.review.findUnique({
      where: { id: reviewId },
      select: { helpfulCount: true },
    });
    return { helpful: false, helpfulCount: Math.max(0, fresh?.helpfulCount ?? 0) };
  }
  await prisma.$transaction([
    prisma.reviewHelpful.create({ data: { reviewId, userId } }),
    prisma.review.update({
      where: { id: reviewId },
      data: { helpfulCount: { increment: 1 } },
    }),
  ]);
  const fresh = await prisma.review.findUnique({
    where: { id: reviewId },
    select: { helpfulCount: true },
  });
  return { helpful: true, helpfulCount: fresh?.helpfulCount ?? 1 };
}

export const reportReviewSchema = z.object({
  reason: z.string().trim().min(3).max(120),
  details: z.string().trim().max(1000).optional().nullable(),
});

export async function reportReview(
  userId: string,
  reviewId: string,
  input: z.infer<typeof reportReviewSchema>,
) {
  const review = await prisma.review.findUnique({
    where: { id: reviewId },
    select: { id: true, productId: true, product: { select: { name: true } } },
  });
  if (!review) throw new AppError("Review not found", 404, "REVIEW_NOT_FOUND");
  const existing = await prisma.reviewReport.findFirst({
    where: { reviewId, userId, status: "OPEN" },
  });
  if (existing) {
    throw new AppError("You have already reported this review", 409, "REPORT_EXISTS");
  }
  const report = await prisma.reviewReport.create({
    data: {
      reviewId,
      userId,
      reason: input.reason,
      details: input.details || null,
    },
  });
  await writeAudit({
    userId,
    action: "review_reported",
    entityType: "ReviewReport",
    entityId: report.id,
    metadata: { reviewId, productId: review.productId, reason: input.reason },
  });
  await notifyAdmins({
    category: "support",
    type: "REVIEW_REPORTED",
    title: "Review reported for abuse",
    body: `A review on ${review.product.name} was reported: ${input.reason}`,
    data: { reviewId, reportId: report.id },
  });
  return { reported: true, id: report.id };
}

export async function listReviewReportsAdmin(status?: string) {
  const reports = await prisma.reviewReport.findMany({
    where: status ? { status } : undefined,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      review: {
        select: {
          id: true,
          rating: true,
          title: true,
          body: true,
          status: true,
          userId: true,
          product: { select: { id: true, name: true, slug: true } },
        },
      },
    },
  });
  return reports.map((r) => ({
    id: r.id,
    reason: r.reason,
    details: r.details,
    status: r.status,
    createdAt: r.createdAt,
    resolvedAt: r.resolvedAt,
    review: r.review,
  }));
}

export async function resolveReviewReport(
  reportId: string,
  action: "DISMISS" | "REMOVE_REVIEW",
  actorId: string,
) {
  const report = await prisma.reviewReport.findUnique({
    where: { id: reportId },
    include: { review: { select: { productId: true } } },
  });
  if (!report) throw new AppError("Report not found", 404, "REPORT_NOT_FOUND");

  if (action === "REMOVE_REVIEW") {
    await prisma.$transaction([
      prisma.reviewReport.updateMany({
        where: { reviewId: report.reviewId, status: "OPEN" },
        data: { status: "RESOLVED", resolvedAt: new Date(), resolvedById: actorId },
      }),
      prisma.review.delete({ where: { id: report.reviewId } }),
    ]);
    await recomputeProductRating(report.review.productId);
  } else {
    await prisma.reviewReport.update({
      where: { id: reportId },
      data: { status: "DISMISSED", resolvedAt: new Date(), resolvedById: actorId },
    });
  }
  await writeAudit({
    userId: actorId,
    action: action === "REMOVE_REVIEW" ? "review_removed_on_report" : "review_report_dismissed",
    entityType: "ReviewReport",
    entityId: reportId,
    metadata: { reviewId: report.reviewId },
  });
  return { resolved: true };
}

export async function recomputeProductRating(productId: string) {
  const agg = await prisma.review.aggregate({
    where: { productId, status: "APPROVED" },
    _avg: { rating: true },
    _count: { _all: true },
  });
  await prisma.product.update({
    where: { id: productId },
    data: {
      ratingAvg: agg._avg.rating ? Number(agg._avg.rating.toFixed(2)) : 0,
      ratingCount: agg._count._all,
    },
  });
  invalidateCatalogCache();
}

export async function setReviewReply(reviewId: string, reply: string | null, actorId: string) {
  const existing = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!existing) throw new AppError("Review not found", 404, "REVIEW_NOT_FOUND");
  const updated = await prisma.review.update({
    where: { id: reviewId },
    data: {
      adminReply: reply && reply.trim() ? reply.trim().slice(0, 1000) : null,
      adminRepliedAt: reply && reply.trim() ? new Date() : null,
    },
    select: { id: true, adminReply: true, adminRepliedAt: true },
  });
  await writeAudit({
    userId: actorId,
    action: "review_replied",
    entityType: "Review",
    entityId: reviewId,
  });
  if (reply && reply.trim()) {
    await notify({
      userId: existing.userId,
      category: "support",
      type: "REVIEW_REPLY",
      title: "ShopKart replied to your review",
      body: reply.trim().slice(0, 500),
      data: { reviewId },
    }).catch(() => undefined);
  }
  return updated;
}
