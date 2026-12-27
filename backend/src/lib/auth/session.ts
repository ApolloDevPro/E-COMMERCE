import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import { config } from "@/lib/config";
import { AppError, getClientIp, getUserAgent } from "@/lib/http";
import { sha256, generateToken } from "@/lib/auth/crypto";
import { prisma } from "@/lib/prisma";
import { getAccessProfile, type AuthUser } from "@/lib/auth/rbac";

export type SessionContext = {
  sessionId: string;
  user: AuthUser;
  expiresAt: Date;
};

export async function createSession(
  userId: string,
  options: {
    rememberMe?: boolean;
    request: Request;
  },
): Promise<{ token: string; expiresAt: Date; sessionId: string }> {
  const token = generateToken();
  const ttlMs = options.rememberMe
    ? config.rememberMeTtlDays * 24 * 60 * 60 * 1000
    : config.sessionTtlHours * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);

  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash: sha256(token),
      rememberMe: options.rememberMe ?? false,
      expiresAt,
      ipAddress: getClientIp(options.request),
      userAgent: getUserAgent(options.request),
    },
  });

  return { token, expiresAt, sessionId: session.id };
}

export function setSessionCookie(
  response: NextResponse,
  token: string,
  expiresAt: Date,
): void {
  response.cookies.set(config.sessionCookieName, token, {
    httpOnly: true,
    sameSite: config.cookieSameSite,
    secure: config.isProduction,
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(config.sessionCookieName, "", {
    httpOnly: true,
    sameSite: config.cookieSameSite,
    secure: config.isProduction,
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionContext(): Promise<SessionContext | null> {
  const store = await cookies();
  const token = store.get(config.sessionCookieName)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
        },
      },
    },
  });
  if (!session) return null;
  if (session.revokedAt) return null;
  if (session.expiresAt.getTime() <= Date.now()) return null;
  if (session.user.status === "SUSPENDED" || session.user.status === "DELETED") {
    return null;
  }

  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60 * 1000) {
    await prisma.session
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
  }

  const access = await getAccessProfile(session.user.id);
  return {
    sessionId: session.id,
    expiresAt: session.expiresAt,
    user: {
      id: session.user.id,
      fullName: session.user.fullName,
      email: session.user.email,
      phone: session.user.phone,
      status: session.user.status,
      roles: access.roles,
      permissions: access.permissions,
    },
  };
}

export async function requireUser(): Promise<SessionContext> {
  const context = await getSessionContext();
  if (!context) {
    throw new AppError("Authentication required", 401, "UNAUTHENTICATED");
  }
  if (context.user.status === "PENDING_VERIFICATION") {
    throw new AppError(
      "Verify your email or phone number to activate your account",
      403,
      "ACCOUNT_NOT_ACTIVE",
    );
  }
  if (context.user.status === "DELETION_REQUESTED") {
    throw new AppError(
      "This account is scheduled for deletion",
      403,
      "ACCOUNT_DELETION_REQUESTED",
    );
  }
  return context;
}

export async function requirePermission(permission: string): Promise<SessionContext> {
  const context = await requireUser();
  if (!context.user.permissions.includes(permission)) {
    throw new AppError(
      "You do not have permission to perform this action",
      403,
      "FORBIDDEN",
    );
  }
  return context;
}

export async function requireAnyPermission(permissions: string[]): Promise<SessionContext> {
  const context = await requireUser();
  if (!permissions.some((p) => context.user.permissions.includes(p))) {
    throw new AppError(
      "You do not have permission to perform this action",
      403,
      "FORBIDDEN",
    );
  }
  return context;
}

export function tokenFromRequest(request: NextRequest): string | null {
  const store = request.cookies.get(config.sessionCookieName);
  return store?.value ?? null;
}
