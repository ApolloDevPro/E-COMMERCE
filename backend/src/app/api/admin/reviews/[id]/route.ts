import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { invalidateCatalogCache } from "@/lib/cache";

const statusSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]),
});

async function recomputeProductRating(productId: string) {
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

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const body = statusSchema.parse(await readJson(request));

    const existing = await prisma.review.findUnique({ where: { id } });
    if (!existing) throw new AppError("Review not found", 404, "REVIEW_NOT_FOUND");

    const updated = await prisma.review.update({
      where: { id },
      data: { status: body.status },
    });
    await recomputeProductRating(existing.productId);

    await writeAudit({
      userId: session.user.id,
      action: "review_moderated",
      entityType: "Review",
      entityId: id,
      metadata: { status: body.status, productId: existing.productId },
    });

    return ok(updated);
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const existing = await prisma.review.findUnique({ where: { id } });
    if (!existing) throw new AppError("Review not found", 404, "REVIEW_NOT_FOUND");

    await prisma.review.delete({ where: { id } });
    await recomputeProductRating(existing.productId);

    await writeAudit({
      userId: session.user.id,
      action: "review_deleted",
      entityType: "Review",
      entityId: id,
      metadata: { productId: existing.productId },
    });

    return ok({ message: "Review deleted" });
  } catch (error) {
    return handleError(error);
  }
}
