import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS, PERMISSION_CATALOGUE } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.ROLES_MANAGE);
    const roles = await prisma.role.findMany({
      orderBy: { code: "asc" },
      include: {
        permissions: { include: { permission: { select: { code: true } } } },
        _count: { select: { users: true } },
      },
    });
    return ok({
      permissions: PERMISSION_CATALOGUE,
      roles: roles.map((role) => ({
        id: role.id,
        code: role.code,
        name: role.name,
        description: role.description,
        userCount: role._count.users,
        permissions: role.permissions.map((rp) => rp.permission.code),
      })),
    });
  } catch (error) {
    return handleError(error);
  }
}
