import type { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

const querySchema = z.object({
  q: z.string().trim().max(120).optional(),
  entityType: z.string().trim().max(60).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  format: z.enum(["json", "csv"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export async function GET(request: NextRequest) {
  try {
    await requirePermission(PERMISSIONS.USERS_MANAGE);
    const query = querySchema.parse(
      Object.fromEntries(request.nextUrl.searchParams.entries()),
    );

    let occurredAt: { gte?: Date; lte?: Date } | undefined;
    if (query.from || query.to) {
      occurredAt = {};
      if (query.from) {
        const d = new Date(query.from);
        if (Number.isNaN(d.getTime())) throw new AppError("from is not a valid date", 422, "INVALID_DATE");
        occurredAt.gte = d;
      }
      if (query.to) {
        const d = new Date(query.to);
        if (Number.isNaN(d.getTime())) throw new AppError("to is not a valid date", 422, "INVALID_DATE");
        d.setUTCHours(23, 59, 59, 999);
        occurredAt.lte = d;
      }
    }

    const where = {
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(occurredAt ? { occurredAt } : {}),
      ...(query.q
        ? {
            OR: [
              { action: { contains: query.q, mode: "insensitive" as const } },
              { entityType: { contains: query.q, mode: "insensitive" as const } },
              { ipAddress: { contains: query.q, mode: "insensitive" as const } },
              { user: { fullName: { contains: query.q, mode: "insensitive" as const } } },
              { user: { email: { contains: query.q, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    if (query.format === "csv") {
      const logs = await prisma.auditLog.findMany({
        where,
        orderBy: { occurredAt: "desc" },
        take: 1000,
        include: { user: { select: { fullName: true, email: true } } },
      });
      const header = ["Occurred At", "Action", "Actor Name", "Actor Email", "Entity Type", "Entity ID", "IP Address", "Metadata"];
      const rows = logs.map((l) =>
        [
          l.occurredAt.toISOString(),
          l.action,
          l.user?.fullName ?? "System",
          l.user?.email ?? "",
          l.entityType ?? "",
          l.entityId ?? "",
          l.ipAddress ?? "",
          l.metadata ? JSON.stringify(l.metadata) : "",
        ]
          .map(csvCell)
          .join(","),
      );
      return new Response([header.join(","), ...rows].join("\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="shopkart-audit-logs.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    const skip = (query.page - 1) * query.pageSize;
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
