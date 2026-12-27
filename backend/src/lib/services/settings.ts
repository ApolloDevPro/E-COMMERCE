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
  country: string;
  supportedLanguages: string[];
  defaultLanguage: string;
  timezone: string;
  districts: string[];
  maintenanceMessage: string;
  newsletterEnabled: boolean;
  flashSaleEnabled: boolean;
  flashSaleEndsAt: string | null;
  flashSaleTitle: string;
  paymentTimeoutMinutes: number;
  maxDeliveryAttempts: number;
  returnShippingFee: number;
  freeReturnShipping: boolean;
  socialFacebook: string | null;
  socialInstagram: string | null;
  socialTwitter: string | null;
  supportWhatsApp: string | null;
  efrisEnabled: boolean;
  efrisTin: string;
  efrisDeviceNo: string;
  efrisEnvironment: "sandbox" | "production";
  paymentProviderMode: "sandbox" | "live";
  metadataTitle: string;
  metadataDescription: string;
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
  country: "Uganda",
  supportedLanguages: ["en"],
  defaultLanguage: "en",
  timezone: "Africa/Kampala",
  districts: [
    "Kampala",
    "Wakiso",
    "Mukono",
    "Entebbe",
    "Jinja",
    "Gulu",
    "Mbarara",
    "Mbale",
    "Masaka",
    "Fort Portal",
    "Arua",
    "Lira",
  ],
  maintenanceMessage:
    "We are performing scheduled maintenance. Please check back shortly.",
  newsletterEnabled: true,
  flashSaleEnabled: false,
  flashSaleEndsAt: null,
  flashSaleTitle: "Flash sale",
  paymentTimeoutMinutes: 30,
  maxDeliveryAttempts: 3,
  returnShippingFee: 0,
  freeReturnShipping: true,
  socialFacebook: null,
  socialInstagram: null,
  socialTwitter: null,
  supportWhatsApp: null,
  efrisEnabled: false,
  efrisTin: "",
  efrisDeviceNo: "",
  efrisEnvironment: "sandbox",
  paymentProviderMode: "sandbox",
  metadataTitle: "ShopKart Uganda — Online Shopping for Electronics, Fashion & More",
  metadataDescription:
    "ShopKart is Uganda's online store for smartphones, laptops, fashion, home essentials and more. Secure payment, mobile money and cash on delivery.",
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
  if (patch.supportedLanguages !== undefined) {
    if (
      !Array.isArray(patch.supportedLanguages) ||
      patch.supportedLanguages.length === 0 ||
      !patch.supportedLanguages.every((l) => typeof l === "string" && /^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(l))
    ) {
      throw new AppError("supportedLanguages must be a non-empty list of language codes", 422, "INVALID_SETTING");
    }
  }
  if (patch.districts !== undefined) {
    if (
      !Array.isArray(patch.districts) ||
      !patch.districts.every((d) => typeof d === "string" && d.trim().length > 0)
    ) {
      throw new AppError("districts must be a list of district or city names", 422, "INVALID_SETTING");
    }
  }
  if (patch.paymentTimeoutMinutes !== undefined) {
    const value = Number(patch.paymentTimeoutMinutes);
    if (!Number.isInteger(value) || value < 5 || value > 1440) {
      throw new AppError("paymentTimeoutMinutes must be between 5 and 1440", 422, "INVALID_SETTING");
    }
    patch.paymentTimeoutMinutes = value;
  }
  if (patch.maxDeliveryAttempts !== undefined) {
    const value = Number(patch.maxDeliveryAttempts);
    if (!Number.isInteger(value) || value < 1 || value > 10) {
      throw new AppError("maxDeliveryAttempts must be between 1 and 10", 422, "INVALID_SETTING");
    }
    patch.maxDeliveryAttempts = value;
  }
  if (patch.returnShippingFee !== undefined) {
    const value = Number(patch.returnShippingFee);
    if (!Number.isFinite(value) || value < 0) {
      throw new AppError("returnShippingFee must be zero or positive", 422, "INVALID_SETTING");
    }
    patch.returnShippingFee = value;
  }
  for (const key of ["guestCheckoutEnabled", "newsletterEnabled", "flashSaleEnabled", "freeReturnShipping", "efrisEnabled"] as const) {
    if (patch[key] !== undefined && typeof patch[key] !== "boolean") {
      throw new AppError(`${key} must be a boolean`, 422, "INVALID_SETTING");
    }
  }
  if (patch.efrisEnvironment !== undefined && patch.efrisEnvironment !== "sandbox" && patch.efrisEnvironment !== "production") {
    throw new AppError("efrisEnvironment must be sandbox or production", 422, "INVALID_SETTING");
  }
  if (patch.paymentProviderMode !== undefined && patch.paymentProviderMode !== "sandbox" && patch.paymentProviderMode !== "live") {
    throw new AppError("paymentProviderMode must be sandbox or live", 422, "INVALID_SETTING");
  }
  if (patch.flashSaleEndsAt !== undefined && patch.flashSaleEndsAt !== null) {
    const value = String(patch.flashSaleEndsAt);
    if (Number.isNaN(Date.parse(value))) {
      throw new AppError("flashSaleEndsAt must be a valid date", 422, "INVALID_SETTING");
    }
    patch.flashSaleEndsAt = new Date(value).toISOString();
  }
  for (const key of ["socialFacebook", "socialInstagram", "socialTwitter", "supportWhatsApp"] as const) {
    if (patch[key] !== undefined && patch[key] !== null && typeof patch[key] !== "string") {
      throw new AppError(`${key} must be text or null`, 422, "INVALID_SETTING");
    }
    if (typeof patch[key] === "string" && patch[key] && !/^https?:\/\//i.test(patch[key] as string)) {
      throw new AppError(`${key} must be an http(s) URL`, 422, "INVALID_SETTING");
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
