import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS, ROLE_DEFINITIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.USERS_MANAGE);
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        twoFactorEnabled: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        lastLoginAt: true,
        createdAt: true,
        roles: { include: { role: { select: { code: true, name: true } } } },
        _count: { select: { sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } } } } },
      },
    });
    return ok({
      users: users.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        status: u.status,
        emailVerified: Boolean(u.emailVerifiedAt),
        phoneVerified: Boolean(u.phoneVerifiedAt),
        twoFactorEnabled: u.twoFactorEnabled,
        failedLoginAttempts: u.failedLoginAttempts,
        lockedUntil: u.lockedUntil,
        activeSessions: u._count.sessions,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
        roles: u.roles.map((r) => r.role.code),
      })),
      availableRoles: ROLE_DEFINITIONS.map((r) => ({
        code: r.code,
        name: r.name,
        description: r.description,
      })),
    });
  } catch (error) {
    return handleError(error);
  }
}
