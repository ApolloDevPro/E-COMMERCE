import { z } from "zod";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

const actionSchema = z.object({
  action: z.enum(["ACTIVATE", "SUSPEND", "UNLOCK", "REVOKE_SESSIONS"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requirePermission(PERMISSIONS.USERS_MANAGE);
    const { id } = await context.params;
    const body = actionSchema.parse(await readJson(request));

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) throw new AppError("User not found", 404, "USER_NOT_FOUND");

    if (body.action === "SUSPEND" && target.id === session.user.id) {
      throw new AppError("You cannot suspend your own account", 422, "CANNOT_SUSPEND_SELF");
    }

    if (target.id !== session.user.id && !session.user.roles.includes("SUPER_ADMIN")) {
      const targetRoles = await prisma.userRole.findMany({
        where: { userId: id },
        include: { role: { select: { code: true } } },
      });
      if (targetRoles.some((r) => r.role.code === "SUPER_ADMIN")) {
        throw new AppError(
          "Only a super administrator can manage another super administrator",
          403,
          "FORBIDDEN",
        );
      }
    }

    if (body.action === "ACTIVATE") {
      await prisma.user.update({
        where: { id },
        data: { status: "ACTIVE", failedLoginAttempts: 0, lockedUntil: null },
      });
    } else if (body.action === "SUSPEND") {
      await prisma.$transaction([
        prisma.user.update({ where: { id }, data: { status: "SUSPENDED" } }),
        prisma.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
      ]);
    } else if (body.action === "UNLOCK") {
      await prisma.user.update({
        where: { id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    } else if (body.action === "REVOKE_SESSIONS") {
      await prisma.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await writeAudit({
      userId: session.user.id,
      action: `user_${body.action.toLowerCase()}`,
      entityType: "User",
      entityId: id,
    });

    const refreshed = await prisma.user.findUnique({
      where: { id },
      select: { id: true, status: true, failedLoginAttempts: true, lockedUntil: true },
    });

    return ok(refreshed);
  } catch (error) {
    return handleError(error);
  }
}
