import { randomBytes } from "node:crypto";
import { z } from "zod";
import { config, TERMS_VERSION } from "@/lib/config";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  emailSchema,
  normalizeEmail,
  normalizePhone,
  phoneSchema,
  validatePasswordStrength,
} from "@/lib/validation";
import {
  hashPassword,
  sha256,
  verifyPassword,
} from "@/lib/auth/crypto";
import {
  createSession,
  getSessionContext,
  setSessionCookie,
} from "@/lib/auth/session";
import { getAccessProfile } from "@/lib/auth/rbac";
import type { NextResponse } from "next/server";
import { devOtpPayload, issueOtp, verifyOtp } from "@/lib/services/otp";
import { Prisma, type User } from "@prisma/client";

// ---------------------------------------------------------------- schemas

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name").max(120),
    email: z.union([z.literal(""), emailSchema]).optional(),
    phone: z.union([z.literal(""), phoneSchema]).optional(),
    password: z.string().min(1, "Enter a password"),
    confirmPassword: z.string().min(1, "Confirm your password"),
    acceptTerms: z.boolean().refine((v) => v === true, {
      message: "You must accept the terms and conditions",
    }),
  })
  .superRefine((data, ctx) => {
    const hasEmail = Boolean(data.email);
    const hasPhone = Boolean(data.phone);
    if (!hasEmail && !hasPhone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["email"],
        message: "Enter an email address or a phone number (at least one is required)",
      });
    }
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "Passwords do not match",
      });
    }
  });

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, "Enter your email or phone number").max(254),
  password: z.string().min(1, "Enter your password"),
  rememberMe: z.boolean().optional().default(false),
});

export const verifyIdentifierSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  code: z.string().trim().min(4).max(12).optional(),
  token: z.string().trim().min(10).optional(),
});

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
});

export const resetPasswordSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  code: z.string().trim().min(4).max(12).optional(),
  token: z.string().trim().min(10).optional(),
  newPassword: z.string().min(1),
  confirmPassword: z.string().min(1),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(1),
  confirmPassword: z.string().min(1),
});

export const contactChangeSchema = z
  .object({
    password: z.string().min(1),
    newEmail: z.union([z.literal(""), emailSchema]).optional(),
    newPhone: z.union([z.literal(""), phoneSchema]).optional(),
  })
  .refine((d) => Boolean(d.newEmail) || Boolean(d.newPhone), {
    message: "Provide a new email address or phone number",
  });

export const twoFactorSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  code: z.string().trim().min(4).max(12),
  rememberMe: z.boolean().optional().default(false),
});

export const toggleTwoFactorSchema = z.object({
  enabled: z.boolean(),
  password: z.string().min(1),
});

// ---------------------------------------------------------------- helpers

export type PublicUser = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  twoFactorEnabled: boolean;
  roles: string[];
  permissions: string[];
};

export function toPublicUser(user: User, access?: { roles: string[]; permissions: string[] }): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    status: user.status,
    emailVerified: Boolean(user.emailVerifiedAt),
    phoneVerified: Boolean(user.phoneVerifiedAt),
    twoFactorEnabled: user.twoFactorEnabled,
    roles: access?.roles ?? [],
    permissions: access?.permissions ?? [],
  };
}

function normalizeLoginIdentifier(input: string): {
  email?: string;
  phone?: string;
  raw: string;
} {
  const trimmed = input.trim();
  if (trimmed.includes("@")) {
    return { email: normalizeEmail(trimmed), raw: trimmed };
  }
  const phone = normalizePhone(trimmed);
  return { phone: phone ?? undefined, raw: trimmed };
}

async function findUserByIdentifier(identifier: string): Promise<User | null> {
  const norm = normalizeLoginIdentifier(identifier);
  if (norm.email) {
    return prisma.user.findUnique({ where: { email: norm.email } });
  }
  if (norm.phone) {
    return prisma.user.findUnique({ where: { phone: norm.phone } });
  }
  return null;
}

async function audit(input: {
  userId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  await prisma.auditLog
    .create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: (input.metadata ?? {}) as object,
        ipAddress: input.ipAddress,
      },
    })
    .catch(() => undefined);
}

function verificationChannel(identifier: string): "email" | "phone" {
  return identifier.includes("@") ? "email" : "phone";
}

// ---------------------------------------------------------------- registration

export async function register(
  input: z.infer<typeof registerSchema>,
  _request?: Request,
) {
  const email = input.email || undefined;
  const phone = input.phone || undefined;

  if (!email && !phone) {
    throw new AppError(
      "An email address or phone number is required",
      422,
      "IDENTIFIER_REQUIRED",
    );
  }

  const problems = validatePasswordStrength(input.password, {
    email,
    phone,
    fullName: input.fullName,
  });
  if (problems.length > 0) {
    throw new AppError(
      `Choose a stronger password: ${problems.join(" ")}`,
      422,
      "WEAK_PASSWORD",
      problems,
    );
  }

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        ...(email ? [{ email }] : []),
        ...(phone ? [{ phone }] : []),
        ...(email ? [{ pendingEmail: email }] : []),
        ...(phone ? [{ pendingPhone: phone }] : []),
      ],
    },
    select: { id: true, email: true, phone: true, pendingEmail: true, pendingPhone: true },
  });
  if (existing) {
    const emailConflict = Boolean(
      email && (existing.email === email || existing.pendingEmail === email),
    );
    const phoneConflict = Boolean(
      phone && (existing.phone === phone || existing.pendingPhone === phone),
    );
    if (emailConflict || phoneConflict) {
      throw new AppError(
        emailConflict
          ? "An account with this email address already exists"
          : "An account with this phone number already exists",
        409,
        "IDENTIFIER_IN_USE",
      );
    }
  }

  const passwordHash = await hashPassword(input.password);
  let user: User;
  try {
    user = await prisma.user.create({
      data: {
        fullName: input.fullName.trim(),
        email: email ?? null,
        phone: phone ?? null,
        passwordHash,
        status: "PENDING_VERIFICATION",
        termsAcceptedAt: new Date(),
        termsVersion: TERMS_VERSION,
        roles: {
          create: { role: { connect: { code: "CUSTOMER" } } },
        },
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const target = String(
        (error.meta as { target?: unknown } | undefined)?.target ?? "",
      );
      throw new AppError(
        target.includes("phone")
          ? "An account with this phone number already exists"
          : "An account with this email address already exists",
        409,
        "IDENTIFIER_IN_USE",
      );
    }
    throw error;
  }

  const verifications: Array<{
    channel: "email" | "phone";
    identifier: string;
    expiresAt: string;
    devCode?: string;
    devToken?: string;
  }> = [];

  if (email) {
    const issued = await issueOtp({
      userId: user.id,
      identifier: email,
      purpose: "EMAIL_VERIFICATION",
      channel: "email",
    });
    verifications.push({
      channel: "email",
      identifier: email,
      expiresAt: issued.expiresAt.toISOString(),
      ...devOtpPayload(issued),
    });
  }
  if (phone) {
    const issued = await issueOtp({
      userId: user.id,
      identifier: phone,
      purpose: "PHONE_VERIFICATION",
      channel: "phone",
    });
    verifications.push({
      channel: "phone",
      identifier: phone,
      expiresAt: issued.expiresAt.toISOString(),
      ...devOtpPayload(issued),
    });
  }

  await audit({ userId: user.id, action: "account_registered" });

  const access = await getAccessProfile(user.id);
  return {
    user: toPublicUser(user, access),
    requiresVerification: verifications.length > 0,
    verifications,
  };
}

// ---------------------------------------------------------------- verification

const VERIFIABLE_PURPOSES = [
  "EMAIL_VERIFICATION",
  "PHONE_VERIFICATION",
  "EMAIL_CHANGE",
  "PHONE_CHANGE",
] as const;

export async function verifyIdentifier(
  input: z.infer<typeof verifyIdentifierSchema>,
) {
  const norm = normalizeLoginIdentifier(input.identifier);
  const identifier = norm.email ?? norm.phone ?? input.identifier;
  const verified = await verifyOtp({
    identifier,
    purposes: [...VERIFIABLE_PURPOSES],
    code: input.code,
    token: input.token,
  });

  if (!verified.userId) {
    throw new AppError("Verification is not linked to an account", 400, "OTP_INVALID");
  }
  const user = await prisma.user.findUnique({ where: { id: verified.userId } });
  if (!user) {
    throw new AppError("Account not found", 404, "USER_NOT_FOUND");
  }

  const now = new Date();
  const update: Record<string, unknown> = {};
  let activated = false;

  if (verified.purpose === "EMAIL_VERIFICATION") {
    if (user.email !== identifier) {
      throw new AppError("Verification does not match your email address", 400, "OTP_INVALID");
    }
    if (!user.emailVerifiedAt) update.emailVerifiedAt = now;
  } else if (verified.purpose === "PHONE_VERIFICATION") {
    if (user.phone !== identifier) {
      throw new AppError("Verification does not match your phone number", 400, "OTP_INVALID");
    }
    if (!user.phoneVerifiedAt) update.phoneVerifiedAt = now;
  } else if (verified.purpose === "EMAIL_CHANGE") {
    if (user.pendingEmail !== identifier) {
      throw new AppError("Verification does not match a pending email change", 400, "OTP_INVALID");
    }
    update.email = identifier;
    update.pendingEmail = null;
    update.emailVerifiedAt = now;
  } else if (verified.purpose === "PHONE_CHANGE") {
    if (user.pendingPhone !== identifier) {
      throw new AppError("Verification does not match a pending phone change", 400, "OTP_INVALID");
    }
    update.phone = identifier;
    update.pendingPhone = null;
    update.phoneVerifiedAt = now;
  }

  if (user.status === "PENDING_VERIFICATION") {
    const hasVerifiedIdentifier =
      Boolean(update.emailVerifiedAt) ||
      Boolean(update.phoneVerifiedAt) ||
      Boolean(user.emailVerifiedAt) ||
      Boolean(user.phoneVerifiedAt);
    if (hasVerifiedIdentifier) {
      update.status = "ACTIVE";
      activated = true;
    }
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: update,
  });

  await audit({
    userId: user.id,
    action: `${verified.purpose.toLowerCase()}_completed`,
    entityType: "User",
    entityId: user.id,
  });

  const access = await getAccessProfile(user.id);
  return { user: toPublicUser(updated, access), activated };
}

export async function resendVerification(identifierInput: string) {
  const norm = normalizeLoginIdentifier(identifierInput);
  const identifier = norm.email ?? norm.phone;
  const generic = {
    message:
      "If an unverified account matches that contact, a new verification code has been sent.",
  };
  if (!identifier) return generic;

  const user = norm.email
    ? await prisma.user.findUnique({ where: { email: norm.email } })
    : await prisma.user.findUnique({ where: { phone: norm.phone! } });
  if (!user || user.status !== "PENDING_VERIFICATION") return generic;

  let purpose: "EMAIL_VERIFICATION" | "PHONE_VERIFICATION" | null = null;
  if (norm.email && !user.emailVerifiedAt) purpose = "EMAIL_VERIFICATION";
  else if (norm.phone && !user.phoneVerifiedAt) purpose = "PHONE_VERIFICATION";
  if (!purpose) return generic;

  const issued = await issueOtp({
    userId: user.id,
    identifier,
    purpose,
    channel: verificationChannel(identifier),
  });
  return {
    ...generic,
    identifier,
    channel: verificationChannel(identifier),
    expiresAt: issued.expiresAt.toISOString(),
    ...devOtpPayload(issued),
  };
}

// ---------------------------------------------------------------- login

function suspiciousLogin(
  previous: { ipAddress: string | null; userAgent: string | null } | null,
  request: Request,
): string | null {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ?? null;
  const ua = request.headers.get("user-agent")?.slice(0, 500) ?? null;
  if (!previous) return null;
  if (previous.ipAddress && ip && previous.ipAddress !== ip) {
    return "Login from a new IP address";
  }
  if (previous.userAgent && ua && previous.userAgent !== ua) {
    return "Login from a new device or browser";
  }
  return null;
}

async function finishLogin(input: {
  user: User;
  request: Request;
  rememberMe: boolean;
  method: "PASSWORD" | "TWO_FACTOR";
  response?: NextResponse;
}) {
  const previous = await prisma.loginHistory.findFirst({
    where: { userId: input.user.id, success: true },
    orderBy: { occurredAt: "desc" },
    select: { ipAddress: true, userAgent: true },
  });
  const flagReason = suspiciousLogin(previous, input.request);

  const session = await createSession(input.user.id, {
    rememberMe: input.rememberMe,
    request: input.request,
  });

  const ip = input.request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    input.request.headers.get("x-real-ip") ?? null;
  const ua = input.request.headers.get("user-agent")?.slice(0, 500) ?? null;

  await prisma.loginHistory.create({
    data: {
      userId: input.user.id,
      method: input.method,
      success: true,
      ipAddress: ip,
      userAgent: ua,
      flagged: Boolean(flagReason),
      reason: flagReason,
    },
  });
  await prisma.user.update({
    where: { id: input.user.id },
    data: {
      lastLoginAt: new Date(),
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });
  await audit({ userId: input.user.id, action: "login", ipAddress: ip ?? undefined });

  if (flagReason) {
    const { notify } = await import("@/lib/services/notifications");
    await notify({
      userId: input.user.id,
      category: "security",
      type: "SUSPICIOUS_LOGIN",
      title: "New sign-in detected",
      body: `We noticed a sign-in from an unfamiliar device or location (${flagReason}). If this wasn't you, change your password and sign out other devices immediately.`,
      data: { ip, userAgent: ua, reason: flagReason },
    }).catch(() => undefined);
  }

  const access = await getAccessProfile(input.user.id);
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    user: toPublicUser(input.user, access),
    flagged: Boolean(flagReason),
    flagReason,
  };
}

export async function login(
  input: z.infer<typeof loginSchema>,
  request: Request,
) {
  const user = await findUserByIdentifier(input.identifier);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ?? null;
  const ua = request.headers.get("user-agent")?.slice(0, 500) ?? null;

  if (!user) {
    await verifyPassword(input.password, null);
    throw new AppError("Invalid identifier or password", 401, "INVALID_CREDENTIALS");
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    await prisma.loginHistory.create({
      data: {
        userId: user.id,
        method: "PASSWORD",
        success: false,
        ipAddress: ip,
        userAgent: ua,
        reason: "Account temporarily locked",
      },
    });
    throw new AppError(
      `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      423,
      "ACCOUNT_LOCKED",
    );
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    // Increment the failure counter atomically under a row lock so concurrent
    // login attempts can neither lose failures nor race past the lock.
    const { shouldLock, locked } = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ failedLoginAttempts: number; lockedUntil: Date | null }>
      >`SELECT "failedLoginAttempts", "lockedUntil" FROM "User" WHERE "id" = ${user.id} FOR UPDATE`;
      const current = rows[0];
      if (!current) return { shouldLock: false, locked: false };
      if (current.lockedUntil && current.lockedUntil.getTime() > Date.now()) {
        return { shouldLock: false, locked: true };
      }
      const failed = current.failedLoginAttempts + 1;
      const shouldLockNow = failed >= config.loginMaxFailedAttempts;
      await tx.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: shouldLockNow ? 0 : failed,
          lockedUntil: shouldLockNow
            ? new Date(Date.now() + config.loginLockMinutes * 60 * 1000)
            : null,
        },
      });
      return { shouldLock: shouldLockNow, locked: false };
    });
    await prisma.loginHistory.create({
      data: {
        userId: user.id,
        method: "PASSWORD",
        success: false,
        ipAddress: ip,
        userAgent: ua,
        reason: locked
          ? "Account temporarily locked"
          : shouldLock
            ? "Too many failed attempts"
            : "Incorrect password",
      },
    });
    if (locked) {
      throw new AppError(
        "Too many failed attempts. Try again in a few minutes.",
        423,
        "ACCOUNT_LOCKED",
      );
    }
    if (shouldLock) {
      throw new AppError(
        `Too many failed attempts. Your account is locked for ${config.loginLockMinutes} minutes.`,
        423,
        "ACCOUNT_LOCKED",
      );
    }
    throw new AppError("Invalid identifier or password", 401, "INVALID_CREDENTIALS");
  }

  if (user.status === "SUSPENDED" || user.status === "DELETED") {
    throw new AppError("This account is not available. Contact support.", 403, "ACCOUNT_SUSPENDED");
  }
  if (user.status === "DELETION_REQUESTED") {
    throw new AppError(
      "This account is scheduled for deletion. Contact support to restore it.",
      403,
      "ACCOUNT_DELETION_REQUESTED",
    );
  }
  if (user.status === "PENDING_VERIFICATION") {
    throw new AppError(
      "Verify your email address or phone number to activate your account.",
      403,
      "ACCOUNT_NOT_ACTIVE",
      { identifier: user.email ?? user.phone },
    );
  }

  if (user.twoFactorEnabled) {
    const identifier = user.email ?? user.phone;
    if (!identifier) {
      throw new AppError("No verified contact is available for two-factor authentication", 400);
    }
    const issued = await issueOtp({
      userId: user.id,
      identifier,
      purpose: "TWO_FACTOR",
      channel: verificationChannel(identifier),
    });
    return {
      twoFactorRequired: true as const,
      identifier,
      channel: verificationChannel(identifier),
      expiresAt: issued.expiresAt.toISOString(),
      ...devOtpPayload(issued),
    };
  }

  const result = await finishLogin({
    user,
    request,
    rememberMe: input.rememberMe ?? false,
    method: "PASSWORD",
  });
  return { twoFactorRequired: false as const, ...result };
}

export async function verifyTwoFactor(
  input: z.infer<typeof twoFactorSchema>,
  request: Request,
) {
  const norm = normalizeLoginIdentifier(input.identifier);
  const identifier = norm.email ?? norm.phone ?? input.identifier;
  const user = await findUserByIdentifier(input.identifier);
  if (!user) {
    throw new AppError("Invalid verification code", 400, "OTP_INVALID");
  }

  const verified = await verifyOtp({
    identifier,
    purposes: ["TWO_FACTOR"],
    code: input.code,
  });
  if (verified.userId !== user.id) {
    throw new AppError("Invalid verification code", 400, "OTP_INVALID");
  }
  if (user.status !== "ACTIVE") {
    throw new AppError("This account is not active", 403, "ACCOUNT_NOT_ACTIVE");
  }
  return finishLogin({
    user,
    request,
    rememberMe: input.rememberMe ?? false,
    method: "TWO_FACTOR",
  });
}

export async function logout(sessionId: string | null): Promise<void> {
  if (!sessionId) return;
  await prisma.session
    .updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    .catch(() => undefined);
}

// ---------------------------------------------------------------- password management

export async function requestPasswordReset(identifierInput: string) {
  const generic = {
    message:
      "If an account matches that email or phone, password reset instructions have been sent.",
  };
  const norm = normalizeLoginIdentifier(identifierInput);
  const identifier = norm.email ?? norm.phone;
  if (!identifier) return generic;
  const user = norm.email
    ? await prisma.user.findUnique({ where: { email: norm.email } })
    : await prisma.user.findUnique({ where: { phone: norm.phone! } });
  if (!user || (user.status !== "ACTIVE" && user.status !== "PENDING_VERIFICATION")) {
    return generic;
  }
  const issued = await issueOtp({
    userId: user.id,
    identifier,
    purpose: "PASSWORD_RESET",
    channel: verificationChannel(identifier),
  });
  return {
    ...generic,
    channel: verificationChannel(identifier),
    expiresAt: issued.expiresAt.toISOString(),
    ...devOtpPayload(issued),
  };
}

export async function resetPassword(input: z.infer<typeof resetPasswordSchema>) {
  if (input.newPassword !== input.confirmPassword) {
    throw new AppError("Passwords do not match", 422, "PASSWORD_MISMATCH");
  }
  const norm = normalizeLoginIdentifier(input.identifier);
  const identifier = norm.email ?? norm.phone ?? input.identifier;
  const record = await verifyOtp({
    identifier,
    purposes: ["PASSWORD_RESET"],
    code: input.code,
    token: input.token,
    consume: false,
  });
  if (!record.userId) {
    throw new AppError("This reset link is not valid", 400, "OTP_INVALID");
  }
  const user = await prisma.user.findUnique({ where: { id: record.userId } });
  if (!user) throw new AppError("Account not found", 404, "USER_NOT_FOUND");

  const problems = validatePasswordStrength(input.newPassword, {
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
  });
  if (problems.length > 0) {
    throw new AppError(
      `Choose a stronger password: ${problems.join(" ")}`,
      422,
      "WEAK_PASSWORD",
      problems,
    );
  }
  if (await verifyPassword(input.newPassword, user.passwordHash)) {
    throw new AppError(
      "Your new password must be different from your current password",
      422,
      "PASSWORD_REUSED",
    );
  }

  const passwordHash = await hashPassword(input.newPassword);
  await prisma.$transaction(async (tx) => {
    const consumed = await tx.otpCode.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count === 0) {
      throw new AppError(
        "This verification code is invalid or has already been used",
        400,
        "OTP_INVALID",
      );
    }
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
    });
    await tx.session.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
  await audit({ userId: user.id, action: "password_reset" });
  return { message: "Your password has been reset. Sign in with your new password." };
}

export async function changePassword(
  userId: string,
  currentSessionId: string,
  input: z.infer<typeof changePasswordSchema>,
) {
  if (input.newPassword !== input.confirmPassword) {
    throw new AppError("Passwords do not match", 422, "PASSWORD_MISMATCH");
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("Account not found", 404, "USER_NOT_FOUND");

  const valid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError("Your current password is incorrect", 403, "INVALID_PASSWORD");
  }
  const problems = validatePasswordStrength(input.newPassword, {
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
  });
  if (problems.length > 0) {
    throw new AppError(
      `Choose a stronger password: ${problems.join(" ")}`,
      422,
      "WEAK_PASSWORD",
      problems,
    );
  }
  if (await verifyPassword(input.newPassword, user.passwordHash)) {
    throw new AppError(
      "Your new password must be different from your current password",
      422,
      "PASSWORD_REUSED",
    );
  }

  const passwordHash = await hashPassword(input.newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.session.updateMany({
      where: { userId, revokedAt: null, id: { not: currentSessionId } },
      data: { revokedAt: new Date() },
    }),
  ]);
  await audit({ userId, action: "password_changed" });
  return { message: "Password updated. Other devices have been signed out." };
}

export async function requestContactChange(
  userId: string,
  input: z.infer<typeof contactChangeSchema>,
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("Account not found", 404, "USER_NOT_FOUND");

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError("Your password is incorrect", 403, "INVALID_PASSWORD");
  }

  const results: Array<{
    channel: "email" | "phone";
    identifier: string;
    expiresAt: string;
    devCode?: string;
    devToken?: string;
  }> = [];

  if (input.newEmail) {
    if (input.newEmail === user.email) {
      throw new AppError("That is already your email address", 409, "IDENTIFIER_UNCHANGED");
    }
    const taken = await prisma.user.findFirst({
      where: {
        OR: [{ email: input.newEmail }, { pendingEmail: input.newEmail }],
        NOT: { id: userId },
      },
      select: { id: true },
    });
    if (taken) {
      throw new AppError("That email address is already in use", 409, "IDENTIFIER_IN_USE");
    }
    await prisma.user.update({
      where: { id: userId },
      data: { pendingEmail: input.newEmail },
    });
    const issued = await issueOtp({
      userId,
      identifier: input.newEmail,
      purpose: "EMAIL_CHANGE",
      channel: "email",
    });
    results.push({
      channel: "email",
      identifier: input.newEmail,
      expiresAt: issued.expiresAt.toISOString(),
      ...devOtpPayload(issued),
    });
  }

  if (input.newPhone) {
    if (input.newPhone === user.phone) {
      throw new AppError("That is already your phone number", 409, "IDENTIFIER_UNCHANGED");
    }
    const taken = await prisma.user.findFirst({
      where: {
        OR: [{ phone: input.newPhone }, { pendingPhone: input.newPhone }],
        NOT: { id: userId },
      },
      select: { id: true },
    });
    if (taken) {
      throw new AppError("That phone number is already in use", 409, "IDENTIFIER_IN_USE");
    }
    await prisma.user.update({
      where: { id: userId },
      data: { pendingPhone: input.newPhone },
    });
    const issued = await issueOtp({
      userId,
      identifier: input.newPhone,
      purpose: "PHONE_CHANGE",
      channel: "phone",
    });
    results.push({
      channel: "phone",
      identifier: input.newPhone,
      expiresAt: issued.expiresAt.toISOString(),
      ...devOtpPayload(issued),
    });
  }

  return { verifications: results };
}

export async function setTwoFactor(
  userId: string,
  input: z.infer<typeof toggleTwoFactorSchema>,
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("Account not found", 404, "USER_NOT_FOUND");
  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError("Your password is incorrect", 403, "INVALID_PASSWORD");
  }
  if (input.enabled && !user.emailVerifiedAt && !user.phoneVerifiedAt) {
    throw new AppError(
      "Verify an email address or phone number before enabling two-factor authentication",
      400,
      "NO_VERIFIED_IDENTIFIER",
    );
  }
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { twoFactorEnabled: input.enabled },
  });
  await audit({
    userId,
    action: input.enabled ? "two_factor_enabled" : "two_factor_disabled",
  });
  const access = await getAccessProfile(userId);
  return { user: toPublicUser(updated, access) };
}

export async function getCurrentSessionWithCookie(
  response: NextResponse,
  token: string,
  expiresAt: Date,
): Promise<NextResponse> {
  setSessionCookie(response, token, expiresAt);
  return response;
}

export async function loginOrRegisterWithGoogle(
  input: {
    email: string;
    fullName: string;
    avatarUrl?: string | null;
    rememberMe?: boolean;
  },
  request: Request,
) {
  const email = normalizeEmail(input.email);
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    null;
  const ua = request.headers.get("user-agent")?.slice(0, 500) ?? null;

  let user = await prisma.user.findUnique({ where: { email } });

  if (user) {
    const access = await getAccessProfile(user.id);
    const isStaff =
      access.roles.some((role) => role !== "CUSTOMER") ||
      access.permissions.length > 0;
    if (isStaff) {
      await prisma.loginHistory.create({
        data: {
          userId: user.id,
          method: "OTP",
          success: false,
          flagged: true,
          ipAddress: ip,
          userAgent: ua,
          reason: "Google sign-in blocked for admin/staff account",
        },
      });
      await audit({
        userId: user.id,
        action: "google_login_blocked_staff",
        entityType: "User",
        entityId: user.id,
        ipAddress: ip ?? undefined,
      });
      throw new AppError(
        "Admin and staff accounts cannot sign in with Google. Please use your email and password.",
        403,
        "ADMIN_GOOGLE_DISABLED",
      );
    }

    if (user.status === "SUSPENDED") {
      throw new AppError(
        "Your account has been suspended. Contact support for assistance.",
        403,
        "ACCOUNT_SUSPENDED",
      );
    }
    if (user.status === "DELETED") {
      throw new AppError("This account is no longer active.", 403, "ACCOUNT_DELETED");
    }
    if (user.status === "DELETION_REQUESTED") {
      throw new AppError(
        "This account is scheduled for deletion.",
        403,
        "ACCOUNT_DELETION_REQUESTED",
      );
    }

    const updates: Prisma.UserUpdateInput = {};
    if (!user.emailVerifiedAt) updates.emailVerifiedAt = new Date();
    if (user.status === "PENDING_VERIFICATION") updates.status = "ACTIVE";
    if (!user.avatarUrl && input.avatarUrl) updates.avatarUrl = input.avatarUrl;
    if (Object.keys(updates).length > 0) {
      user = await prisma.user.update({ where: { id: user.id }, data: updates });
    }
  } else {
    const randomPassword = randomBytes(48).toString("base64url");
    const passwordHash = await hashPassword(randomPassword);
    const now = new Date();
    user = await prisma.user.create({
      data: {
        fullName: input.fullName.trim().slice(0, 120) || email.split("@")[0],
        email,
        passwordHash,
        avatarUrl: input.avatarUrl || null,
        status: "ACTIVE",
        emailVerifiedAt: now,
        termsAcceptedAt: now,
        termsVersion: TERMS_VERSION,
        roles: {
          create: { role: { connect: { code: "CUSTOMER" } } },
        },
      },
    });
    await audit({
      userId: user.id,
      action: "account_registered_google",
      entityType: "User",
      entityId: user.id,
      ipAddress: ip ?? undefined,
    });
  }

  const previous = await prisma.loginHistory.findFirst({
    where: { userId: user.id, success: true },
    orderBy: { occurredAt: "desc" },
    select: { ipAddress: true, userAgent: true },
  });
  const flagReason = suspiciousLogin(previous, request);
  const session = await createSession(user.id, {
    rememberMe: input.rememberMe ?? true,
    request,
  });

  await prisma.loginHistory.create({
    data: {
      userId: user.id,
      method: "OTP",
      success: true,
      ipAddress: ip,
      userAgent: ua,
      flagged: Boolean(flagReason),
      reason: flagReason ? `Google OAuth (${flagReason})` : "Google OAuth",
    },
  });
  await prisma.user.update({
    where: { id: user.id },
    data: {
      lastLoginAt: new Date(),
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });
  await audit({
    userId: user.id,
    action: "login_google",
    entityType: "User",
    entityId: user.id,
    ipAddress: ip ?? undefined,
  });

  const access = await getAccessProfile(user.id);
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    user: toPublicUser(user, access),
    flagged: Boolean(flagReason),
    flagReason,
  };
}

export async function currentSession() {
  return getSessionContext();
}

export { sha256 };
