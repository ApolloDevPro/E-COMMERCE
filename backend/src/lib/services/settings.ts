import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { AppError } from "@/lib/http";
import type { PaymentMethod } from "@prisma/client";

export type StoreSettings = {
  siteName: string;
  logoUrl: string | null;
  description: string;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  operatingStatus: "OPEN" | "MAINTENANCE";
  currency: string;
  taxRateBps: number;
  guestCheckoutEnabled: boolean;
  returnWindowDays: number;
  codMaxAmount: number | null;
  paymentMethodsEnabled: PaymentMethod[];
};

export const DEFAULT_SETTINGS: StoreSettings = {
  siteName: "ShopKart",
  logoUrl: null,
  description:
    "Uganda's online store for smartphones, laptops, fashion, home essentials and more.",
  contactEmail: "support@shopkart.ug",
  contactPhone: "+256700000000",
  contactAddress: "Kampala, Uganda",
  operatingStatus: "OPEN",
  currency: "UGX",
  taxRateBps: 0,
  guestCheckoutEnabled: true,
  returnWindowDays: 7,
  codMaxAmount: 2000000,
  paymentMethodsEnabled: [
    "MTN_MOBILE_MONEY",
    "AIRTEL_MONEY",
    "CARD",
    "BANK_TRANSFER",
    "CASH_ON_DELIVERY",
  ],
};

export async function getSettings(): Promise<StoreSettings> {
  const rows = await prisma.siteSetting.findMany().catch(() => []);
  const out: StoreSettings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    if (row.key in out) {
      (out as Record<string, unknown>)[row.key] = row.value;
    }
  }
  return out;
}

export function validateSettingsPatch(
  input: Record<string, unknown>,
): Partial<StoreSettings> {
  const allowed = new Set(Object.keys(DEFAULT_SETTINGS));
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!allowed.has(key)) continue;
    if (value === undefined) continue;
    patch[key] = value;
  }
  if (patch.operatingStatus !== undefined) {
    if (patch.operatingStatus !== "OPEN" && patch.operatingStatus !== "MAINTENANCE") {
      throw new AppError("operatingStatus must be OPEN or MAINTENANCE", 422, "INVALID_SETTING");
    }
  }
  if (patch.taxRateBps !== undefined) {
    const value = Number(patch.taxRateBps);
    if (!Number.isInteger(value) || value < 0 || value > 5000) {
      throw new AppError("taxRateBps must be an integer between 0 and 5000", 422, "INVALID_SETTING");
    }
    patch.taxRateBps = value;
  }
  if (patch.returnWindowDays !== undefined) {
    const value = Number(patch.returnWindowDays);
    if (!Number.isInteger(value) || value < 0 || value > 90) {
      throw new AppError("returnWindowDays must be between 0 and 90", 422, "INVALID_SETTING");
    }
    patch.returnWindowDays = value;
  }
  if (patch.codMaxAmount !== undefined && patch.codMaxAmount !== null) {
    const value = Number(patch.codMaxAmount);
    if (!Number.isFinite(value) || value < 0) {
      throw new AppError("codMaxAmount must be zero or positive", 422, "INVALID_SETTING");
    }
    patch.codMaxAmount = value;
  }
  if (patch.guestCheckoutEnabled !== undefined && typeof patch.guestCheckoutEnabled !== "boolean") {
    throw new AppError("guestCheckoutEnabled must be a boolean", 422, "INVALID_SETTING");
  }
  if (patch.paymentMethodsEnabled !== undefined) {
    const valid: PaymentMethod[] = [
      "MTN_MOBILE_MONEY",
      "AIRTEL_MONEY",
      "CARD",
      "BANK_TRANSFER",
      "CASH_ON_DELIVERY",
    ];
    if (
      !Array.isArray(patch.paymentMethodsEnabled) ||
      !patch.paymentMethodsEnabled.every((m) => typeof m === "string" && valid.includes(m as PaymentMethod))
    ) {
      throw new AppError("paymentMethodsEnabled contains an invalid method", 422, "INVALID_SETTING");
    }
  }
  return patch as Partial<StoreSettings>;
}

export async function updateSettings(
  input: Record<string, unknown>,
  userId?: string,
): Promise<StoreSettings> {
  const patch = validateSettingsPatch(input);
  if (Object.keys(patch).length === 0) {
    throw new AppError("No settings supplied", 400, "NO_CHANGES");
  }
  const entries = Object.entries(patch);
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.siteSetting.upsert({
        where: { key },
        update: { value: value as object, updatedById: userId ?? null },
        create: { key, value: value as object, updatedById: userId ?? null },
      }),
    ),
  );
  await writeAudit({
    userId,
    action: "settings_updated",
    entityType: "SiteSetting",
    metadata: { keys: entries.map(([key]) => key) },
  });
  return getSettings();
}
