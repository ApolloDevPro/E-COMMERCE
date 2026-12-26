import { AppError, handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    await requirePermission(PERMISSIONS.USERS_MANAGE);
    const { id } = await context.params;

    const user = await prisma.user.findUnique({
      where: { id },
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
        updatedAt: true,
        roles: { include: { role: { select: { code: true, name: true } } } },
        addresses: {
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
          select: {
            id: true,
            label: true,
            recipientName: true,
            phone: true,
            district: true,
            city: true,
            area: true,
            streetLine: true,
            isDefault: true,
          },
        },
        orders: {
          orderBy: { placedAt: "desc" },
          take: 25,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            paymentStatus: true,
            grandTotal: true,
            currency: true,
            placedAt: true,
          },
        },
        loginHistory: {
          orderBy: { occurredAt: "desc" },
          take: 20,
          select: {
            id: true,
            method: true,
            success: true,
            flagged: true,
            reason: true,
            ipAddress: true,
            userAgent: true,
            occurredAt: true,
          },
        },
        sessions: {
          where: { revokedAt: null, expiresAt: { gt: new Date() } },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            ipAddress: true,
            userAgent: true,
            createdAt: true,
            expiresAt: true,
          },
        },
      },
    });

    if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");

    return ok({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      status: user.status,
      emailVerified: Boolean(user.emailVerifiedAt),
      phoneVerified: Boolean(user.phoneVerifiedAt),
      twoFactorEnabled: user.twoFactorEnabled,
      failedLoginAttempts: user.failedLoginAttempts,
      lockedUntil: user.lockedUntil,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      roles: user.roles.map((r) => r.role.code),
      addresses: user.addresses,
      orders: user.orders.map((o) => ({
        ...o,
        grandTotal: Number(o.grandTotal),
      })),
      loginHistory: user.loginHistory,
      activeSessions: user.sessions,
    });
  } catch (error) {
    return handleError(error);
  }
}
