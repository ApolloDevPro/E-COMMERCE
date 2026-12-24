import { z } from "zod";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { phoneSchema } from "@/lib/validation";
import { toPublicUser } from "@/lib/services/auth";
import { getAccessProfile } from "@/lib/auth/rbac";

const isoDate = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid date")
  .transform((value) => new Date(value));

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120).optional(),
  dateOfBirth: z.union([z.literal(""), isoDate]).optional(),
  avatarUrl: z
    .union([z.literal(""), z.string().trim().url("Enter a valid image URL").max(500)])
    .optional(),
});

export const addressSchema = z.object({
  label: z.string().trim().max(40).optional().nullable(),
  recipientName: z.string().trim().min(2, "Enter the recipient's name").max(120),
  phone: phoneSchema,
  district: z.string().trim().min(2, "Select a district").max(80),
  city: z.string().trim().min(2, "Enter a city or town").max(80),
  area: z.string().trim().min(2, "Enter an area or neighbourhood").max(80),
  streetLine: z.string().trim().min(2, "Enter the street or house details").max(200),
  landmark: z.string().trim().max(200).optional().nullable(),
  deliveryInstructions: z.string().trim().max(300).optional().nullable(),
  isDefault: z.boolean().optional().default(false),
});

export const updateAddressSchema = addressSchema.partial();

export const updatePreferencesSchema = z.object({
  language: z.enum(["en", "lg", "sw", "fr"]).optional(),
  currency: z.enum(["UGX", "USD", "KES"]).optional(),
  marketingConsent: z.boolean().optional(),
  notificationPrefs: z
    .object({
      email: z
        .object({
          orderUpdates: z.boolean().optional(),
          promotions: z.boolean().optional(),
          wishlistAlerts: z.boolean().optional(),
          security: z.boolean().optional(),
        })
        .partial()
        .optional(),
      sms: z
        .object({
          orderUpdates: z.boolean().optional(),
          promotions: z.boolean().optional(),
          wishlistAlerts: z.boolean().optional(),
        })
        .partial()
        .optional(),
    })
    .partial()
    .optional(),
  privacyPrefs: z
    .object({
      personalisedAds: z.boolean().optional(),
      personalisedRecommendations: z.boolean().optional(),
      profileVisible: z.boolean().optional(),
    })
    .partial()
    .optional(),
});

export async function getProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
      roles: { include: { role: true } },
    },
  });
  if (!user) throw new AppError("Account not found", 404, "USER_NOT_FOUND");

  const access = await getAccessProfile(userId);
  return {
    ...toPublicUser(user, access),
    dateOfBirth: user.dateOfBirth?.toISOString().slice(0, 10) ?? null,
    avatarUrl: user.avatarUrl,
    language: user.language,
    currency: user.currency,
    marketingConsent: user.marketingConsent,
    notificationPrefs: user.notificationPrefs ?? {},
    privacyPrefs: user.privacyPrefs ?? {},
    pendingEmail: user.pendingEmail,
    pendingPhone: user.pendingPhone,
    termsVersion: user.termsVersion,
    termsAcceptedAt: user.termsAcceptedAt,
    createdAt: user.createdAt,
    deletionRequestedAt: user.deletionRequestedAt,
    addresses: user.addresses,
  };
}

export async function updateProfile(
  userId: string,
  input: z.infer<typeof updateProfileSchema>,
) {
  const data: Record<string, unknown> = {};
  if (input.fullName !== undefined) data.fullName = input.fullName.trim();
  if (input.dateOfBirth !== undefined) {
    if (input.dateOfBirth === "") {
      data.dateOfBirth = null;
    } else {
      const dob = input.dateOfBirth;
      if (dob.getTime() > Date.now()) {
        throw new AppError("Date of birth cannot be in the future", 422, "INVALID_DOB");
      }
      const age = (Date.now() - dob.getTime()) / (365.25 * 24 * 3600 * 1000);
      if (age > 120) {
        throw new AppError("Enter a valid date of birth", 422, "INVALID_DOB");
      }
      data.dateOfBirth = dob;
    }
  }
  if (input.avatarUrl !== undefined) {
    data.avatarUrl = input.avatarUrl === "" ? null : input.avatarUrl;
  }
  if (Object.keys(data).length === 0) {
    throw new AppError("No changes supplied", 400, "NO_CHANGES");
  }
  await prisma.user.update({ where: { id: userId }, data });
  return getProfile(userId);
}

export async function updatePreferences(
  userId: string,
  input: z.infer<typeof updatePreferencesSchema>,
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError("Account not found", 404, "USER_NOT_FOUND");

  const merge = (
    current: unknown,
    patch: Record<string, unknown> | undefined,
  ): Record<string, unknown> | undefined => {
    if (!patch) return undefined;
    const base = (current as Record<string, unknown>) ?? {};
    const out: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(patch)) {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        out[key] = { ...((base[key] as Record<string, unknown>) ?? {}), ...value };
      } else if (value !== undefined) {
        out[key] = value;
      }
    }
    return out;
  };

  const data: Record<string, unknown> = {};
  if (input.language !== undefined) data.language = input.language;
  if (input.currency !== undefined) data.currency = input.currency;
  if (input.marketingConsent !== undefined) data.marketingConsent = input.marketingConsent;
  const notificationPrefs = merge(user.notificationPrefs, input.notificationPrefs);
  if (notificationPrefs) data.notificationPrefs = notificationPrefs;
  const privacyPrefs = merge(user.privacyPrefs, input.privacyPrefs);
  if (privacyPrefs) data.privacyPrefs = privacyPrefs;

  if (Object.keys(data).length === 0) {
    throw new AppError("No changes supplied", 400, "NO_CHANGES");
  }
  await prisma.user.update({ where: { id: userId }, data });
  return getProfile(userId);
}

// ---------------------------------------------------------------- addresses

export async function listAddresses(userId: string) {
  return prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

async function getOwnedAddress(userId: string, addressId: string) {
  const address = await prisma.address.findFirst({
    where: { id: addressId, userId },
  });
  if (!address) {
    throw new AppError("Address not found", 404, "ADDRESS_NOT_FOUND");
  }
  return address;
}

export async function createAddress(
  userId: string,
  input: z.infer<typeof addressSchema>,
) {
  const count = await prisma.address.count({ where: { userId } });
  const makeDefault = input.isDefault || count === 0;
  return prisma.$transaction(async (tx) => {
    if (makeDefault) {
      await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
    }
    return tx.address.create({
      data: {
        userId,
        label: input.label || null,
        recipientName: input.recipientName,
        phone: input.phone,
        district: input.district,
        city: input.city,
        area: input.area,
        streetLine: input.streetLine,
        landmark: input.landmark || null,
        deliveryInstructions: input.deliveryInstructions || null,
        isDefault: makeDefault,
      },
    });
  });
}

export async function updateAddress(
  userId: string,
  addressId: string,
  input: z.infer<typeof updateAddressSchema>,
) {
  const existing = await getOwnedAddress(userId, addressId);
  const data: Record<string, unknown> = {};
  for (const key of [
    "label",
    "recipientName",
    "phone",
    "district",
    "city",
    "area",
    "streetLine",
    "landmark",
    "deliveryInstructions",
  ] as const) {
    if (input[key] !== undefined) {
      data[key] = input[key] === "" ? null : input[key];
    }
  }
  if (input.isDefault === true && !existing.isDefault) {
    return prisma.$transaction(async (tx) => {
      await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      return tx.address.update({
        where: { id: addressId },
        data: { ...data, isDefault: true },
      });
    });
  }
  if (input.isDefault === false && existing.isDefault) {
    // Unsetting default is allowed; the customer can pick another address.
    data.isDefault = false;
  }
  if (Object.keys(data).length === 0) {
    throw new AppError("No changes supplied", 400, "NO_CHANGES");
  }
  return prisma.address.update({ where: { id: addressId }, data });
}

export async function deleteAddress(userId: string, addressId: string) {
  const existing = await getOwnedAddress(userId, addressId);
  await prisma.$transaction(async (tx) => {
    await tx.address.delete({ where: { id: addressId } });
    if (existing.isDefault) {
      const next = await tx.address.findFirst({
        where: { userId },
        orderBy: { createdAt: "asc" },
      });
      if (next) {
        await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    }
  });
  return { message: "Address deleted" };
}

export async function setDefaultAddress(userId: string, addressId: string) {
  await getOwnedAddress(userId, addressId);
  return prisma.$transaction(async (tx) => {
    await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
    return tx.address.update({ where: { id: addressId }, data: { isDefault: true } });
  });
}

// ---------------------------------------------------------------- data rights

export async function requestAccountDeletion(userId: string) {
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { status: "DELETION_REQUESTED", deletionRequestedAt: new Date() },
    }),
    prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.auditLog.create({
      data: { userId, action: "account_deletion_requested", entityType: "User", entityId: userId },
    }),
  ]);
  return {
    message:
      "Your account deletion request has been received. We will verify and complete it within the configured period. Records we must keep by law will be retained securely.",
  };
}

export async function exportPersonalData(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      addresses: true,
      wishlists: { include: { items: { include: { product: { select: { name: true, sku: true } } } } } },
      loginHistory: { orderBy: { occurredAt: "desc" }, take: 100 },
    },
  });
  if (!user) throw new AppError("Account not found", 404, "USER_NOT_FOUND");

  await prisma.auditLog.create({
    data: { userId, action: "personal_data_exported", entityType: "User", entityId: userId },
  });

  return {
    exportedAt: new Date().toISOString(),
    profile: {
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      dateOfBirth: user.dateOfBirth,
      avatarUrl: user.avatarUrl,
      language: user.language,
      currency: user.currency,
      marketingConsent: user.marketingConsent,
      notificationPrefs: user.notificationPrefs,
      privacyPrefs: user.privacyPrefs,
      termsAcceptedAt: user.termsAcceptedAt,
      termsVersion: user.termsVersion,
      createdAt: user.createdAt,
    },
    addresses: user.addresses,
    wishlists: user.wishlists.map((w) => ({
      name: w.name,
      items: w.items.map((i) => ({
        product: i.product.name,
        sku: i.product.sku,
        addedAt: i.createdAt,
      })),
    })),
    consents: {
      marketing: user.marketingConsent,
      termsVersion: user.termsVersion,
      notificationPrefs: user.notificationPrefs,
      privacyPrefs: user.privacyPrefs,
    },
    loginHistory: user.loginHistory.map((h) => ({
      method: h.method,
      success: h.success,
      occurredAt: h.occurredAt,
      ipAddress: h.ipAddress,
    })),
    orders: [],
  };
}

export async function getLoginHistory(userId: string) {
  const history = await prisma.loginHistory.findMany({
    where: { userId },
    orderBy: { occurredAt: "desc" },
    take: 50,
    select: {
      id: true,
      method: true,
      success: true,
      ipAddress: true,
      userAgent: true,
      flagged: true,
      reason: true,
      occurredAt: true,
    },
  });
  return history;
}

export async function listSessions(userId: string, currentSessionId: string) {
  const sessions = await prisma.session.findMany({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { lastSeenAt: "desc" },
    select: {
      id: true,
      rememberMe: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      lastSeenAt: true,
      expiresAt: true,
    },
  });
  return sessions.map((s) => ({ ...s, current: s.id === currentSessionId }));
}

export async function revokeSession(
  userId: string,
  currentSessionId: string,
  sessionId: string,
) {
  const session = await prisma.session.findFirst({
    where: { id: sessionId, userId },
  });
  if (!session) throw new AppError("Session not found", 404, "SESSION_NOT_FOUND");
  await prisma.session.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
  });
  return { message: "Session signed out", current: sessionId === currentSessionId };
}
