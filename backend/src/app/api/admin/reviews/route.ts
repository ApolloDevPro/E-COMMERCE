import type { NextRequest } from "next/server";
import { z } from "zod";
import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

const querySchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export async function GET(request: NextRequest) {
  try {
    await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const query = querySchema.parse(
      Object.fromEntries(request.nextUrl.searchParams.entries()),
    );
    const where = query.status ? { status: query.status } : {};
    const skip = (query.page - 1) * query.pageSize;

    const [reviews, total, counts] = await Promise.all([
      prisma.review.findMany({
        where,
        orderBy: [{ createdAt: "desc" }],
        skip,
        take: query.pageSize,
        include: {
          product: { select: { id: true, name: true, slug: true } },
          user: { select: { id: true, fullName: true, email: true } },
        },
      }),
      prisma.review.count({ where }),
      prisma.review.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);

    const statusCounts: Record<string, number> = {
      PENDING: 0,
      APPROVED: 0,
      REJECTED: 0,
    };
    for (const c of counts) statusCounts[c.status] = c._count._all;

    return ok({
      reviews,
      counts: statusCounts,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
        hasNext: skip + reviews.length < total,
        hasPrevious: query.page > 1,
      },
    });
  } catch (error) {
    return handleError(error);
  }
}
