import { z } from "zod";
import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/http";
import { writeAudit } from "@/lib/audit";

const schema = z.object({
  roles: z
    .array(
      z.enum([
        "CUSTOMER",
        "ADMINISTRATOR",
        "SUPER_ADMIN",
        "SELLER",
        "DELIVERY_PERSONNEL",
        "CUSTOMER_SUPPORT_AGENT",
        "FINANCE_OFFICER",
        "INVENTORY_MANAGER",
      ]),
    )
    .min(1)
    .max(8),
});

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requirePermission(PERMISSIONS.ROLES_MANAGE);
    const { id } = await context.params;
    const body = schema.parse(await readJson(request));

    const target = await prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!target) throw new AppError("User not found", 404, "USER_NOT_FOUND");

    const uniqueCodes = Array.from(new Set(body.roles));
    const roles = await prisma.role.findMany({ where: { code: { in: uniqueCodes } } });
    if (roles.length !== uniqueCodes.length) {
      throw new AppError("One or more roles do not exist", 422, "ROLE_NOT_FOUND");
    }

    await prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId: id } });
      await tx.userRole.createMany({
        data: roles.map((role) => ({
          userId: id,
          roleId: role.id,
          assignedById: session.user.id,
        })),
      });
    });
    await writeAudit({
      userId: session.user.id,
      action: "roles_assigned",
      entityType: "User",
      entityId: id,
      metadata: { roles: uniqueCodes },
    });
    return ok({ userId: id, roles: uniqueCodes });
  } catch (error) {
    return handleError(error);
  }
}
