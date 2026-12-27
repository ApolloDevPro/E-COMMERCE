import { z } from "zod";
import { randomBytes } from "node:crypto";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().toLowerCase().email().max(254).nullable().optional(),
  phone: z.string().trim().min(7).max(30).nullable().optional(),
});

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

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.USERS_MANAGE);
    const { id } = await context.params;
    const input = patchSchema.parse(await readJson(request));
    const existing = await prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, phone: true },
    });
    if (!existing) throw new AppError("User not found", 404, "USER_NOT_FOUND");

    if (input.email !== undefined && input.email !== existing.email) {
      if (input.email) {
        const clash = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
        if (clash) throw new AppError("An account with this email address already exists", 409, "IDENTIFIER_IN_USE");
      }
    }
    if (input.phone !== undefined && input.phone !== existing.phone) {
      if (input.phone) {
        const clash = await prisma.user.findUnique({ where: { phone: input.phone }, select: { id: true } });
        if (clash) throw new AppError("An account with this phone number already exists", 409, "IDENTIFIER_IN_USE");
      }
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.email !== undefined
          ? {
              email: input.email,
              ...(input.email !== existing.email ? { emailVerifiedAt: null } : {}),
            }
          : {}),
        ...(input.phone !== undefined
          ? {
              phone: input.phone,
              ...(input.phone !== existing.phone ? { phoneVerifiedAt: null } : {}),
            }
          : {}),
      },
      select: { id: true, fullName: true, email: true, phone: true, status: true },
    });
    await writeAudit({
      userId: session.user.id,
      action: "user_updated_by_admin",
      entityType: "User",
      entityId: id,
      metadata: { fields: Object.keys(input) },
    });
    return ok(updated);
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.USERS_MANAGE);
    const { id } = await context.params;
    if (id === session.user.id) {
      throw new AppError("You cannot delete your own account from the admin panel", 422, "SELF_DELETE");
    }
    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, status: true, roles: { select: { role: { select: { code: true } } } } },
    });
    if (!target) throw new AppError("User not found", 404, "USER_NOT_FOUND");
    const isSuperTarget = target.roles.some((r) => r.role.code === "SUPER_ADMIN");
    if (isSuperTarget) {
      const actorIsSuper = session.user.roles.includes("SUPER_ADMIN");
      const superCount = await prisma.userRole.count({ where: { role: { code: "SUPER_ADMIN" } } });
      if (!actorIsSuper || superCount <= 1) {
        throw new AppError("Cannot delete this super administrator account", 403, "FORBIDDEN");
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.otpCode.deleteMany({ where: { userId: id } });
      await tx.address.deleteMany({ where: { userId: id } });
      await tx.cart.deleteMany({ where: { userId: id } });
      await tx.wishlist.deleteMany({ where: { userId: id } });
      await tx.userRole.deleteMany({ where: { userId: id } });
      await tx.newsletterSubscriber.deleteMany({
        where: { email: { in: [target.id] } },
      });
      await tx.user.update({
        where: { id },
        data: {
          fullName: "Deleted user",
          email: null,
          phone: null,
          pendingEmail: null,
          pendingPhone: null,
          passwordHash: `deleted-${randomBytes(24).toString("hex")}`,
          avatarUrl: null,
          dateOfBirth: null,
          language: "en",
          notificationPrefs: {},
          privacyPrefs: {},
          marketingConsent: false,
          twoFactorEnabled: false,
          lockedUntil: null,
          failedLoginAttempts: 0,
          status: "DELETED",
          deletionRequestedAt: new Date(),
        },
      });
    });
    await writeAudit({
      userId: session.user.id,
      action: "user_deleted_anonymised",
      entityType: "User",
      entityId: id,
      metadata: { previousStatus: target.status },
    });
    return ok({ deleted: true, id, anonymised: true });
  } catch (error) {
    return handleError(error);
  }
}
