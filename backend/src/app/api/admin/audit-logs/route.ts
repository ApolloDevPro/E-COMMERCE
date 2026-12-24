import type { NextRequest } from "next/server";
import { z } from "zod";
import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

const querySchema = z.object({
  q: z.string().trim().max(120).optional(),
  entityType: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

export async function GET(request: NextRequest) {
  try {
    await requirePermission(PERMISSIONS.USERS_MANAGE);
    const query = querySchema.parse(
      Object.fromEntries(request.nextUrl.searchParams.entries()),
    );
    const skip = (query.page - 1) * query.pageSize;

    const where = {
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.q
        ? {
            OR: [
              { action: { contains: query.q, mode: "insensitive" as const } },
              { entityType: { contains: query.q, mode: "insensitive" as const } },
              { user: { fullName: { contains: query.q, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const [logs, total, entityGroups] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { occurredAt: "desc" },
        skip,
        take: query.pageSize,
        include: { user: { select: { id: true, fullName: true, email: true } } },
      }),
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        distinct: ["entityType"],
        where: { entityType: { not: null } },
        select: { entityType: true },
        orderBy: { entityType: "asc" },
      }),
    ]);

    return ok({
      logs: logs.map((l) => ({
        id: l.id,
        action: l.action,
        entityType: l.entityType,
        entityId: l.entityId,
        metadata: l.metadata,
        ipAddress: l.ipAddress,
        occurredAt: l.occurredAt,
        actor: l.user ? { id: l.user.id, fullName: l.user.fullName, email: l.user.email } : null,
      })),
      entityTypes: entityGroups.map((e) => e.entityType).filter(Boolean),
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
        hasNext: skip + logs.length < total,
        hasPrevious: query.page > 1,
      },
    });
  } catch (error) {
    return handleError(error);
  }
}
