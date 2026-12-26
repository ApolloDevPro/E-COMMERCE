import { z } from "zod";
import type { Prisma, RoleCode, UserStatus } from "@prisma/client";
import { AppError, handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS, ROLE_DEFINITIONS } from "@/lib/auth/rbac";
import { hashPassword } from "@/lib/auth/crypto";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { emailSchema, phoneSchema, validatePasswordStrength } from "@/lib/validation";

const USER_STATUSES: UserStatus[] = [
  "PENDING_VERIFICATION",
  "ACTIVE",
  "SUSPENDED",
  "DELETION_REQUESTED",
  "DELETED",
];

const ROLE_CODES = ROLE_DEFINITIONS.map((r) => r.code) as [RoleCode, ...RoleCode[]];

const listQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(USER_STATUSES as [UserStatus, ...UserStatus[]]).optional(),
  role: z.enum(ROLE_CODES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

const createUserSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter the full name").max(120),
    email: z.union([z.literal(""), emailSchema]).optional(),
    phone: z.union([z.literal(""), phoneSchema]).optional(),
    password: z.string().min(1, "Enter a password"),
    roles: z.array(z.enum(ROLE_CODES)).min(1, "Select at least one role"),
  })
  .superRefine((data, ctx) => {
    if (!data.email && !data.phone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "Provide an email address or phone number",
      });
    }
    const problems = validatePasswordStrength(data.password, {
      email: data.email || null,
      phone: data.phone || null,
      fullName: data.fullName,
    });
    if (problems.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message: problems[0],
      });
    }
  });

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.USERS_MANAGE);
    const url = new URL(request.url);
    const query = listQuerySchema.parse(Object.fromEntries(url.searchParams));
    const skip = (query.page - 1) * query.pageSize;

    const where: Prisma.UserWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.role ? { roles: { some: { role: { code: query.role } } } } : {}),
      ...(query.q
        ? {
            OR: [
              { fullName: { contains: query.q, mode: "insensitive" } },
              { email: { contains: query.q, mode: "insensitive" } },
              { phone: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: query.pageSize,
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
          _count: {
            select: {
              sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } } },
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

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
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
        hasNext: skip + users.length < total,
        hasPrevious: query.page > 1,
      },
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.USERS_MANAGE);
    const input = createUserSchema.parse(await readJson(request));
    const uniqueRoles = [...new Set(input.roles)];
    const assignsNonCustomer = uniqueRoles.some((r) => r !== "CUSTOMER");
    if (assignsNonCustomer && !session.user.permissions.includes(PERMISSIONS.ROLES_MANAGE)) {
      throw new AppError("Assigning staff roles requires the roles:manage permission", 403, "FORBIDDEN");
    }

    const email = input.email || null;
    const phone = input.phone || null;
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
      select: { email: true, phone: true },
    });
    if (existing) {
      throw new AppError(
        email && existing.email === email
          ? "An account with this email address already exists"
          : "An account with this phone number already exists",
        409,
        "IDENTIFIER_IN_USE",
      );
    }

    const passwordHash = await hashPassword(input.password);
    const now = new Date();
    const created = await prisma.user.create({
      data: {
        fullName: input.fullName,
        email,
        phone,
        passwordHash,
        status: "ACTIVE",
        emailVerifiedAt: email ? now : null,
        phoneVerifiedAt: phone ? now : null,
        roles: {
          create: uniqueRoles.map((code) => ({ role: { connect: { code } } })),
        },
      },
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
        roles: { include: { role: { select: { code: true } } } },
      },
    });

    await writeAudit({
      userId: session.user.id,
      action: "user_created_by_admin",
      entityType: "User",
      entityId: created.id,
      metadata: { roles: uniqueRoles },
    });

    return ok(
      {
        id: created.id,
        fullName: created.fullName,
        email: created.email,
        phone: created.phone,
        status: created.status,
        emailVerified: Boolean(created.emailVerifiedAt),
        phoneVerified: Boolean(created.phoneVerifiedAt),
        twoFactorEnabled: created.twoFactorEnabled,
        failedLoginAttempts: created.failedLoginAttempts,
        lockedUntil: created.lockedUntil,
        activeSessions: 0,
        lastLoginAt: created.lastLoginAt,
        createdAt: created.createdAt,
        roles: created.roles.map((r) => r.role.code),
      },
      201,
    );
  } catch (error) {
    return handleError(error);
  }
}
