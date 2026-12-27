import type { RoleCode } from "@prisma/client";
import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS, PERMISSION_CATALOGUE } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

const bodySchema = z.object({
  permissions: z.array(z.string().trim().min(2).max(80)).max(100),
});

type Ctx = { params: Promise<{ code: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.ROLES_MANAGE);
    const { code } = await context.params;
    const roleCode = code.toUpperCase() as RoleCode;
    if (roleCode === "SUPER_ADMIN") {
      throw new AppError("The super administrator role always has every permission", 422, "ROLE_LOCKED");
    }
    const body = bodySchema.parse(await readJson(request));
    const valid = new Set(PERMISSION_CATALOGUE.map((p) => p.code));
    const wanted = Array.from(new Set(body.permissions));
    const invalid = wanted.filter((p) => !valid.has(p as (typeof PERMISSION_CATALOGUE)[number]["code"]));
    if (invalid.length > 0) {
      throw new AppError(`Unknown permission(s): ${invalid.join(", ")}`, 422, "INVALID_PERMISSION");
    }
    const role = await prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) throw new AppError("Role not found", 404, "ROLE_NOT_FOUND");

    const permissionRows = await prisma.permission.findMany({ where: { code: { in: wanted } } });
    if (permissionRows.length !== wanted.length) {
      throw new AppError("One or more permissions are not registered", 422, "INVALID_PERMISSION");
    }
    await prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (permissionRows.length > 0) {
        await tx.rolePermission.createMany({
          data: permissionRows.map((p) => ({ roleId: role.id, permissionId: p.id })),
        });
      }
    });
    await writeAudit({
      userId: session.user.id,
      action: "role_permissions_updated",
      entityType: "Role",
      entityId: role.id,
      metadata: { role: roleCode, permissions: wanted },
    });
    return ok({ role: roleCode, permissions: wanted });
  } catch (error) {
    return handleError(error);
  }
}
