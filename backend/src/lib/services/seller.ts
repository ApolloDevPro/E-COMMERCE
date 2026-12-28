import { randomBytes } from "node:crypto";
import { z } from "zod";
import { Prisma, type OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/http";
import { writeAudit } from "@/lib/audit";
import { invalidateCatalogCache } from "@/lib/cache";
import { roundMoney } from "@/lib/pricing";
import { orderStatusLabel } from "@/lib/orders";
import { deliveryStatusLabel } from "@/lib/delivery";
import { notify, notifyAdmins } from "@/lib/services/notifications";
import { devOtpPayload, issueOtp, verifyOtp } from "@/lib/services/otp";
import { slugify, uniqueSlug } from "@/lib/services/catalog";
import { newReference, createRefund } from "@/lib/services/refunds";
import {
  addLedgerEntry,
  creditSellerOrderEarning,
  restoreOrderItemsStock,
  sellerBalance,
  syncMasterOrderStatus,
} from "@/lib/services/seller-finance";

export const SELLER_AGREEMENT_VERSION = "2026-12-v1";
export const MIN_PAYOUT_AMOUNT = 10000;

export const PAYOUT_PROVIDERS = [
  "MTN_MOBILE_MONEY",
  "AIRTEL_MONEY",
  "BANK_TRANSFER",
] as const;
export type PayoutProvider = (typeof PAYOUT_PROVIDERS)[number];

export const PAYOUT_PROVIDER_LABELS: Record<string, string> = {
  MTN_MOBILE_MONEY: "MTN Mobile Money",
  AIRTEL_MONEY: "Airtel Money",
  BANK_TRANSFER: "Bank transfer",
};

export const HANDOVER_LABELS: Record<string, string> = {
  RIDER_COLLECTION: "Rider collection",
  HUB_DROP_OFF: "Hub drop-off",
  SELLER_DELIVERY: "Seller self-delivery",
};

export const SELLER_DOCUMENT_TYPES = [
  "BUSINESS_REGISTRATION",
  "TAX_ID",
  "NATIONAL_ID",
  "TRADING_LICENSE",
  "BANK_STATEMENT",
  "OTHER",
] as const;

export const SELLER_AGREEMENT_SECTIONS: Array<{ heading: string; body: string }> = [
  {
    heading: "1. Selling on ShopKart",
    body: "As a ShopKart seller you list products under your own business name, fulfil the orders you receive and remain responsible for the accuracy of your listings, stock levels and pricing.",
  },
  {
    heading: "2. Commission and fees",
    body: "ShopKart charges a commission on each item sold through the marketplace. The applicable rate is shown in your seller dashboard and is calculated on the item price after any coupon discount. Commission is deducted from your earnings when an order is delivered.",
  },
  {
    heading: "3. Product approval",
    body: "Every product you submit is reviewed by ShopKart before it becomes visible to shoppers. We may reject or unlist listings that are misleading, prohibited, unsafe or infringe third-party rights. You must hold the right to sell everything you list.",
  },
  {
    heading: "4. Order fulfilment and handover",
    body: "You must confirm, pack and hand over parcels within the timeframe shown on each order. Handover can be by rider collection, drop-off at a ShopKart hub, or your own delivery where that option is available. Parcels must be properly packaged and labelled.",
  },
  {
    heading: "5. Payouts",
    body: "Your earnings become available after delivery and are recorded in your seller ledger. Payouts are sent to your verified payout account after you request them, subject to review by our finance team. You must keep your payout account details accurate and verified.",
  },
  {
    heading: "6. Returns, refunds and cancellations",
    body: "When a buyer returns or cancels an item, the corresponding earnings are reversed in your ledger. You must accept valid returns in line with the ShopKart returns policy. Do not dispatch parcels for cancelled orders.",
  },
  {
    heading: "7. Data and buyer privacy",
    body: "You may only use buyer delivery information to fulfil the order. You must not use it for marketing or share it with anyone else. You must never attempt to access orders or data belonging to other sellers.",
  },
  {
    heading: "8. Suspension and closure",
    body: "ShopKart may suspend or close a seller account for policy breaches, repeated late fulfilment, high cancellation rates or fraudulent activity. Outstanding earnings remain payable after deductions for refunds and chargebacks.",
  },
];

// ---------------------------------------------------------------- schemas

export const sellerApplySchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  businessType: z.string().trim().max(80).optional().nullable(),
  description: z
    .string()
    .trim()
    .min(20, "Tell shoppers about your business in at least 20 characters")
    .max(2000),
  businessPhone: z.string().trim().min(7).max(30),
  businessEmail: z.string().trim().email().max(160).optional().nullable(),
  businessAddress: z.string().trim().min(4).max(240),
  district: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  categoryFocus: z.string().trim().max(160).optional().nullable(),
  website: z.string().trim().url().max(240).optional().nullable().or(z.literal("")),
  taxId: z.string().trim().max(60).optional().nullable(),
  logoUrl: z.string().trim().url().max(1000).optional().nullable().or(z.literal("")),
  documents: z
    .array(
      z.object({
        type: z.enum(SELLER_DOCUMENT_TYPES).default("OTHER"),
        title: z.string().trim().min(2).max(120),
        fileUrl: z.string().trim().url().max(1000),
      }),
    )
    .max(6)
    .optional()
    .default([]),
  agreementAccepted: z.literal(true, {
    errorMap: () => ({ message: "You must accept the seller agreement" }),
  }),
});

export const sellerProfileUpdateSchema = z.object({
  businessName: z.string().trim().min(2).max(120).optional(),
  businessType: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().min(20).max(2000).optional(),
  businessPhone: z.string().trim().min(7).max(30).optional(),
  businessEmail: z.string().trim().email().max(160).optional().nullable().or(z.literal("")),
  businessAddress: z.string().trim().min(4).max(240).optional(),
  district: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(80).optional(),
  categoryFocus: z.string().trim().max(160).optional().nullable(),
  website: z.string().trim().url().max(240).optional().nullable().or(z.literal("")),
  taxId: z.string().trim().max(60).optional().nullable(),
  logoUrl: z.string().trim().url().max(1000).optional().nullable().or(z.literal("")),
});

export const sellerDocumentSchema = z.object({
  type: z.enum(SELLER_DOCUMENT_TYPES).default("OTHER"),
  title: z.string().trim().min(2).max(120),
  fileUrl: z.string().trim().url().max(1000),
});

export const payoutAccountSchema = z.object({
  provider: z.enum(PAYOUT_PROVIDERS),
  accountName: z.string().trim().min(2).max(120),
  accountNumber: z.string().trim().min(5).max(40),
  branchName: z.string().trim().max(120).optional().nullable(),
});

export const payoutVerifySchema = z.object({
  code: z.string().trim().min(4).max(10).optional(),
  token: z.string().trim().max(200).optional(),
});

export const payoutRequestSchema = z.object({
  amount: z.coerce.number().positive().max(1_000_000_000),
  note: z.string().trim().max(300).optional().nullable(),
});

export const sellerDecisionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "SUSPEND", "REINSTATE", "CLOSE"]),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const sellerProductDecisionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const sellerProductStatusSchema = z.object({
  status: z.enum(["PROCESSING", "PACKED", "DELIVERED"]),
  note: z.string().trim().max(500).optional().nullable(),
  cashReceived: z.coerce.number().nonnegative().optional().nullable(),
});

export const sellerHandoverSchema = z.object({
  method: z.enum(["RIDER_COLLECTION", "HUB_DROP_OFF", "SELLER_DELIVERY"]),
  note: z.string().trim().max(500).optional().nullable(),
  proofUrl: z.string().trim().url().max(1000).optional().nullable().or(z.literal("")),
  parcelCount: z.coerce.number().int().min(1).max(99).optional().default(1),
});

export const sellerCancelSchema = z.object({
  reason: z.string().trim().min(4).max(300),
});

export const sellerListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "SUSPENDED", "CLOSED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const sellerOrderQuerySchema = z.object({
  status: z
    .enum([
      "PENDING",
      "AWAITING_PAYMENT",
      "CONFIRMED",
      "PROCESSING",
      "PACKED",
      "DISPATCHED",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
      "DELIVERY_FAILED",
      "RETURN_REQUESTED",
      "RETURNED",
      "REFUNDED",
      "PARTIALLY_REFUNDED",
    ])
    .optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const sellerProductQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(["DRAFT", "ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
  approvalStatus: z.enum(["NOT_SUBMITTED", "PENDING", "APPROVED", "REJECTED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminSellerProductQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  approvalStatus: z
    .enum(["NOT_SUBMITTED", "PENDING", "APPROVED", "REJECTED", "ALL"])
    .optional()
    .default("PENDING"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const sellerPageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const commissionRuleSchema = z.object({
  sellerId: z.string().trim().min(1).nullable().optional(),
  categoryId: z.string().trim().min(1).nullable().optional(),
  rate: z.coerce.number().min(0).max(100),
  isActive: z.boolean().optional().default(true),
  effectiveFrom: z.string().trim().datetime().optional().nullable().or(z.literal("")),
  effectiveTo: z.string().trim().datetime().optional().nullable().or(z.literal("")),
  note: z.string().trim().max(240).optional().nullable(),
});

export const commissionRuleUpdateSchema = commissionRuleSchema.partial();

export const sellerReportQuerySchema = z.object({
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
    .optional(),
  format: z.enum(["json", "csv"]).optional().default("json"),
});

const sellerVariantSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().min(1).max(60).optional(),
  title: z.string().trim().min(1).max(80).default("Default"),
  size: z.string().trim().max(40).optional().nullable(),
  color: z.string().trim().max(40).optional().nullable(),
  model: z.string().trim().max(60).optional().nullable(),
  material: z.string().trim().max(60).optional().nullable(),
  storageCapacity: z.string().trim().max(40).optional().nullable(),
  priceOverride: z.coerce.number().positive().nullable().optional(),
  stockQuantity: z.coerce.number().int().min(0).max(1_000_000).optional().default(0),
  lowStockThreshold: z.coerce.number().int().min(0).max(1000).optional(),
  isActive: z.boolean().optional().default(true),
});

const sellerImageSchema = z.object({
  url: z.string().trim().url().max(1000),
  alt: z.string().trim().max(200).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isPrimary: z.boolean().optional(),
});

export const sellerProductSchema = z.object({
  name: z.string().trim().min(2).max(160),
  sku: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().min(20, "Describe the product for shoppers").max(5000),
  categoryId: z.string().trim().min(1),
  brandId: z.string().trim().nullable().optional(),
  price: z.coerce.number().positive().max(1_000_000_000),
  discountPrice: z.coerce.number().positive().max(1_000_000_000).nullable().optional(),
  weightGrams: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
  specifications: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .nullable()
    .optional(),
  images: z.array(sellerImageSchema).max(8).optional().default([]),
  variants: z.array(sellerVariantSchema).max(50).optional().default([]),
});

export const sellerProductUpdateSchema = sellerProductSchema.partial();

export const variantStockSchema = z.object({
  stockQuantity: z.coerce.number().int().min(0).max(1_000_000),
  isActive: z.boolean().optional(),
  lowStockThreshold: z.coerce.number().int().min(0).max(1000).optional(),
});

// ---------------------------------------------------------------- helpers

type PendingPayoutChange = {
  provider: string;
  accountName: string;
  accountNumber: string;
  branchName: string | null;
};

function parsePendingChange(raw: unknown): PendingPayoutChange | null {
  if (!raw || typeof raw !== "object") return null;
  const parsed = payoutAccountSchema.safeParse(raw);
  if (!parsed.success) return null;
  return {
    provider: parsed.data.provider,
    accountName: parsed.data.accountName,
    accountNumber: parsed.data.accountNumber,
    branchName: parsed.data.branchName ?? null,
  };
}

function serializePayoutAccount(account: {
  id: string;
  provider: string;
  accountName: string;
  accountNumber: string;
  branchName: string | null;
  verified: boolean;
  verifiedAt: Date | null;
  pendingChange: unknown;
  otpRequestedAt: Date | null;
}) {
  return {
    id: account.id,
    provider: account.provider,
    providerLabel: PAYOUT_PROVIDER_LABELS[account.provider] ?? account.provider,
    accountName: account.accountName,
    accountNumber: account.accountNumber,
    branchName: account.branchName,
    verified: account.verified,
    verifiedAt: account.verifiedAt,
    pendingChange: parsePendingChange(account.pendingChange),
    otpRequestedAt: account.otpRequestedAt,
  };
}

function serializeDocument(doc: {
  id: string;
  type: string;
  title: string;
  fileUrl: string;
  verified: boolean;
  createdAt: Date;
}) {
  return {
    id: doc.id,
    type: doc.type,
    title: doc.title,
    fileUrl: doc.fileUrl,
    verified: doc.verified,
    createdAt: doc.createdAt,
  };
}

const sellerBaseSelect = {
  id: true,
  userId: true,
  businessName: true,
  slug: true,
  businessType: true,
  description: true,
  businessPhone: true,
  businessEmail: true,
  businessAddress: true,
  district: true,
  city: true,
  categoryFocus: true,
  website: true,
  logoUrl: true,
  taxId: true,
  status: true,
  agreementVersion: true,
  agreementAcceptedAt: true,
  rejectionReason: true,
  suspensionReason: true,
  commissionRate: true,
  approvedAt: true,
  reviewedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.SellerSelect;

type SellerBase = Prisma.SellerGetPayload<{ select: typeof sellerBaseSelect }>;

function serializeSeller(seller: SellerBase) {
  return {
    id: seller.id,
    userId: seller.userId,
    businessName: seller.businessName,
    slug: seller.slug,
    businessType: seller.businessType,
    description: seller.description,
    businessPhone: seller.businessPhone,
    businessEmail: seller.businessEmail,
    businessAddress: seller.businessAddress,
    district: seller.district,
    city: seller.city,
    categoryFocus: seller.categoryFocus,
    website: seller.website,
    logoUrl: seller.logoUrl,
    taxId: seller.taxId,
    status: seller.status,
    statusLabel: seller.status
      .toLowerCase()
      .split("_")
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
      .join(" "),
    agreementVersion: seller.agreementVersion,
    agreementAcceptedAt: seller.agreementAcceptedAt,
    agreementCurrent: seller.agreementVersion === SELLER_AGREEMENT_VERSION,
    rejectionReason: seller.rejectionReason,
    suspensionReason: seller.suspensionReason,
    commissionRate: seller.commissionRate === null ? null : Number(seller.commissionRate),
    approvedAt: seller.approvedAt,
    reviewedAt: seller.reviewedAt,
    createdAt: seller.createdAt,
    updatedAt: seller.updatedAt,
  };
}

const sellerOwnInclude = {
  documents: { orderBy: { createdAt: "desc" as const } },
  payoutAccount: true,
  user: { select: { id: true, fullName: true, email: true, phone: true } },
} satisfies Prisma.SellerInclude;

type SellerOwnRecord = Prisma.SellerGetPayload<{ include: typeof sellerOwnInclude }>;

export function toSellerOwnView(seller: SellerOwnRecord) {
  return {
    ...serializeSeller(seller),
    user: seller.user,
    documents: seller.documents.map(serializeDocument),
    payoutAccount: seller.payoutAccount ? serializePayoutAccount(seller.payoutAccount) : null,
  };
}

export async function getSellerByUserId(userId: string) {
  return prisma.seller.findUnique({ where: { userId }, include: sellerOwnInclude });
}

export async function requireSeller(userId: string): Promise<SellerOwnRecord> {
  const seller = await getSellerByUserId(userId);
  if (!seller) {
    throw new AppError(
      "You do not have a seller account yet. Apply to start selling.",
      403,
      "SELLER_REQUIRED",
    );
  }
  return seller;
}

export async function requireApprovedSeller(userId: string): Promise<SellerOwnRecord> {
  const seller = await requireSeller(userId);
  if (seller.status !== "APPROVED") {
    throw new AppError(
      seller.status === "SUSPENDED"
        ? "Your seller account is suspended. Contact ShopKart support."
        : seller.status === "PENDING"
          ? "Your seller application is still under review."
          : seller.status === "REJECTED"
            ? "Your seller application was not approved."
            : "This seller account is closed.",
      403,
      "SELLER_NOT_APPROVED",
      { sellerStatus: seller.status },
    );
  }
  return seller;
}

async function uniqueSellerSlug(businessName: string, ignoreId?: string): Promise<string> {
  const root = slugify(businessName) || `seller-${Date.now().toString(36)}`;
  let candidate = root;
  for (let i = 0; i < 25; i += 1) {
    const existing = await prisma.seller.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing || existing.id === ignoreId) return candidate;
    candidate = `${root}-${randomBytes(2).toString("hex")}`;
  }
  return `${root}-${Date.now().toString(36)}`;
}

function assertDiscount(price: number, discountPrice: number | null | undefined) {
  if (discountPrice !== null && discountPrice !== undefined && discountPrice >= price) {
    throw new AppError(
      "Discount price must be lower than the normal price",
      422,
      "INVALID_DISCOUNT",
    );
  }
}

function normalizeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  return value.trim() || null;
}

// ---------------------------------------------------------------- onboarding

export function getSellerAgreement() {
  return {
    version: SELLER_AGREEMENT_VERSION,
    title: "ShopKart Seller Agreement",
    updatedAt: "2026-12-01",
    summary:
      "Please read the seller agreement carefully. You must accept the current version before submitting products for approval.",
    sections: SELLER_AGREEMENT_SECTIONS,
  };
}

export async function getMySeller(userId: string) {
  const seller = await getSellerByUserId(userId);
  return {
    seller: seller ? toSellerOwnView(seller) : null,
    agreementVersion: SELLER_AGREEMENT_VERSION,
    agreementCurrent: !seller || seller.agreementVersion === SELLER_AGREEMENT_VERSION,
  };
}

export async function acceptSellerAgreement(
  userId: string,
  input: { version: string; accepted: true },
) {
  if (input.version !== SELLER_AGREEMENT_VERSION) {
    throw new AppError(
      "A newer version of the seller agreement is available. Refresh and read it again.",
      422,
      "AGREEMENT_OUTDATED",
      { currentVersion: SELLER_AGREEMENT_VERSION },
    );
  }
  const seller = await requireSeller(userId);
  await prisma.seller.update({
    where: { id: seller.id },
    data: { agreementVersion: SELLER_AGREEMENT_VERSION, agreementAcceptedAt: new Date() },
  });
  const updated = await getSellerByUserId(userId);
  return toSellerOwnView(updated as SellerOwnRecord);
}

export async function applyAsSeller(userId: string, input: z.infer<typeof sellerApplySchema>) {
  const existing = await getSellerByUserId(userId);
  if (existing) {
    if (existing.status === "PENDING") {
      throw new AppError(
        "Your seller application is already under review.",
        409,
        "SELLER_APPLICATION_PENDING",
      );
    }
    if (existing.status === "APPROVED") {
      throw new AppError("You are already an approved seller.", 409, "SELLER_ALREADY_APPROVED");
    }
    if (existing.status === "SUSPENDED") {
      throw new AppError(
        "Your seller account is suspended. Contact ShopKart support.",
        409,
        "SELLER_SUSPENDED",
      );
    }
    if (existing.status === "CLOSED") {
      throw new AppError(
        "This seller account is closed and cannot be reopened with a new application.",
        409,
        "SELLER_CLOSED",
      );
    }
  }

  const logoUrl = normalizeUrl(input.logoUrl);
  const website = normalizeUrl(input.website);
  const businessEmail = normalizeUrl(input.businessEmail);
  const documents = input.documents ?? [];

  const seller = await prisma.$transaction(async (tx) => {
    if (existing) {
      await tx.sellerDocument.deleteMany({ where: { sellerId: existing.id } });
      return tx.seller.update({
        where: { id: existing.id },
        data: {
          businessName: input.businessName,
          businessType: input.businessType || null,
          description: input.description,
          businessPhone: input.businessPhone,
          businessEmail,
          businessAddress: input.businessAddress,
          district: input.district,
          city: input.city,
          categoryFocus: input.categoryFocus || null,
          website,
          logoUrl,
          taxId: input.taxId || null,
          status: "PENDING",
          rejectionReason: null,
          suspensionReason: null,
          reviewedAt: null,
          reviewedById: null,
          agreementVersion: SELLER_AGREEMENT_VERSION,
          agreementAcceptedAt: new Date(),
          documents: {
            create: documents.map((doc) => ({
              type: doc.type,
              title: doc.title,
              fileUrl: doc.fileUrl,
            })),
          },
        },
        include: sellerOwnInclude,
      });
    }
    const slug = await uniqueSellerSlug(input.businessName);
    return tx.seller.create({
      data: {
        userId,
        businessName: input.businessName,
        slug,
        businessType: input.businessType || null,
        description: input.description,
        businessPhone: input.businessPhone,
        businessEmail,
        businessAddress: input.businessAddress,
        district: input.district,
        city: input.city,
        categoryFocus: input.categoryFocus || null,
        website,
        logoUrl,
        taxId: input.taxId || null,
        status: "PENDING",
        agreementVersion: SELLER_AGREEMENT_VERSION,
        agreementAcceptedAt: new Date(),
        documents: {
          create: documents.map((doc) => ({
            type: doc.type,
            title: doc.title,
            fileUrl: doc.fileUrl,
          })),
        },
      },
      include: sellerOwnInclude,
    });
  });

  await notifyAdmins({
    category: "support",
    type: "SELLER_APPLICATION_SUBMITTED",
    title: "New seller application",
    body: `${seller.businessName} applied to sell on ShopKart.`,
    data: { sellerId: seller.id },
  });

  return toSellerOwnView(seller);
}

export async function updateSellerProfile(
  userId: string,
  input: z.infer<typeof sellerProfileUpdateSchema>,
) {
  const seller = await requireSeller(userId);
  if (seller.status === "CLOSED") {
    throw new AppError("This seller account is closed.", 409, "SELLER_CLOSED");
  }
  const data: Prisma.SellerUpdateInput = {};
  if (input.businessName !== undefined) data.businessName = input.businessName;
  if (input.businessType !== undefined) data.businessType = input.businessType || null;
  if (input.description !== undefined) data.description = input.description;
  if (input.businessPhone !== undefined) data.businessPhone = input.businessPhone;
  if (input.businessEmail !== undefined) data.businessEmail = normalizeUrl(input.businessEmail);
  if (input.businessAddress !== undefined) data.businessAddress = input.businessAddress;
  if (input.district !== undefined) data.district = input.district;
  if (input.city !== undefined) data.city = input.city;
  if (input.categoryFocus !== undefined) data.categoryFocus = input.categoryFocus || null;
  if (input.website !== undefined) data.website = normalizeUrl(input.website);
  if (input.taxId !== undefined) data.taxId = input.taxId || null;
  if (input.logoUrl !== undefined) data.logoUrl = normalizeUrl(input.logoUrl);
  const updated = await prisma.seller.update({
    where: { id: seller.id },
    data,
    include: sellerOwnInclude,
  });
  invalidateCatalogCache();
  return toSellerOwnView(updated);
}

export async function addSellerDocument(userId: string, input: z.infer<typeof sellerDocumentSchema>) {
  const seller = await requireSeller(userId);
  const count = await prisma.sellerDocument.count({ where: { sellerId: seller.id } });
  if (count >= 12) {
    throw new AppError("You can upload up to 12 documents", 409, "DOCUMENT_LIMIT");
  }
  const doc = await prisma.sellerDocument.create({
    data: {
      sellerId: seller.id,
      type: input.type,
      title: input.title,
      fileUrl: input.fileUrl,
    },
  });
  return serializeDocument(doc);
}

export async function removeSellerDocument(userId: string, documentId: string) {
  const seller = await requireSeller(userId);
  const doc = await prisma.sellerDocument.findUnique({ where: { id: documentId } });
  if (!doc || doc.sellerId !== seller.id) {
    throw new AppError("Document not found", 404, "DOCUMENT_NOT_FOUND");
  }
  await prisma.sellerDocument.delete({ where: { id: doc.id } });
  return { message: "Document removed" };
}

// ---------------------------------------------------------------- admin sellers

export async function listSellersAdmin(input: z.infer<typeof sellerListQuerySchema>) {
  const where: Prisma.SellerWhereInput = {};
  if (input.status) where.status = input.status;
  if (input.search) {
    where.OR = [
      { businessName: { contains: input.search, mode: "insensitive" } },
      { slug: { contains: input.search, mode: "insensitive" } },
      { businessEmail: { contains: input.search, mode: "insensitive" } },
      { businessPhone: { contains: input.search, mode: "insensitive" } },
      { user: { fullName: { contains: input.search, mode: "insensitive" } } },
      { user: { email: { contains: input.search, mode: "insensitive" } } },
    ];
  }
  const skip = (input.page - 1) * input.pageSize;
  const [total, rows] = await Promise.all([
    prisma.seller.count({ where }),
    prisma.seller.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: input.pageSize,
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true } },
        _count: {
          select: {
            products: true,
            sellerOrders: true,
            documents: true,
          },
        },
        payoutAccount: { select: { verified: true, provider: true } },
      },
    }),
  ]);
  return {
    items: rows.map((seller) => ({
      ...serializeSeller(seller),
      user: seller.user,
      productCount: seller._count.products,
      orderCount: seller._count.sellerOrders,
      documentCount: seller._count.documents,
      payoutVerified: seller.payoutAccount?.verified ?? false,
      payoutProvider: seller.payoutAccount?.provider ?? null,
    })),
    total,
    page: input.page,
    pageSize: input.pageSize,
    totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
  };
}

export async function getSellerAdmin(id: string) {
  const seller = await prisma.seller.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, fullName: true, email: true, phone: true, status: true } },
      documents: { orderBy: { createdAt: "desc" } },
      payoutAccount: true,
      commissionRules: {
        orderBy: { createdAt: "desc" },
        include: { category: { select: { id: true, name: true, slug: true } } },
      },
      products: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          name: true,
          slug: true,
          sku: true,
          price: true,
          currentPrice: true,
          status: true,
          approvalStatus: true,
          rejectionReason: true,
          submittedAt: true,
          approvedAt: true,
          createdAt: true,
          _count: { select: { variants: true, reviews: true } },
        },
      },
      sellerOrders: {
        orderBy: { createdAt: "desc" },
        take: 20,
        include: {
          order: {
            select: { id: true, orderNumber: true, customerName: true, status: true },
          },
        },
      },
      ledgerEntries: { orderBy: { createdAt: "desc" }, take: 20 },
      payouts: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  if (!seller) throw new AppError("Seller not found", 404, "SELLER_NOT_FOUND");
  const balance = await sellerBalance(seller.id);
  return {
    seller: {
      ...serializeSeller(seller),
      user: seller.user,
      documents: seller.documents.map(serializeDocument),
      payoutAccount: seller.payoutAccount ? serializePayoutAccount(seller.payoutAccount) : null,
      commissionRules: seller.commissionRules.map((rule) => ({
        id: rule.id,
        sellerId: rule.sellerId,
        categoryId: rule.categoryId,
        category: rule.category,
        rate: Number(rule.rate),
        isActive: rule.isActive,
        effectiveFrom: rule.effectiveFrom,
        effectiveTo: rule.effectiveTo,
        note: rule.note,
      })),
    },
    products: seller.products.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      sku: p.sku,
      price: Number(p.price),
      currentPrice: Number(p.currentPrice),
      status: p.status,
      approvalStatus: p.approvalStatus,
      rejectionReason: p.rejectionReason,
      submittedAt: p.submittedAt,
      approvedAt: p.approvedAt,
      createdAt: p.createdAt,
      variantCount: p._count.variants,
      reviewCount: p._count.reviews,
    })),
    recentOrders: seller.sellerOrders.map((so) => ({
      id: so.id,
      code: so.code,
      status: so.status,
      statusLabel: orderStatusLabel(so.status),
      grandTotal: Number(so.grandTotal),
      netEarning: Number(so.netEarning),
      createdAt: so.createdAt,
      order: so.order,
    })),
    ledger: seller.ledgerEntries.map((entry) => ({
      id: entry.id,
      type: entry.type,
      amount: Number(entry.amount),
      balanceAfter: Number(entry.balanceAfter),
      reference: entry.reference,
      note: entry.note,
      createdAt: entry.createdAt,
    })),
    payouts: seller.payouts.map(toPayoutView),
    balance,
  };
}

export async function decideSellerApplication(
  adminId: string,
  sellerId: string,
  input: z.infer<typeof sellerDecisionSchema>,
) {
  const seller = await prisma.seller.findUnique({
    where: { id: sellerId },
    include: { user: { select: { id: true, email: true, phone: true, fullName: true } } },
  });
  if (!seller) throw new AppError("Seller not found", 404, "SELLER_NOT_FOUND");
  if (seller.status === "CLOSED" && input.action !== "CLOSE") {
    throw new AppError("This seller account is closed.", 409, "SELLER_CLOSED");
  }
  const now = new Date();
  const reason = input.reason?.trim() || null;

  if (input.action === "APPROVE") {
    if (seller.status !== "PENDING" && seller.status !== "REJECTED") {
      throw new AppError(
        `Only pending or rejected applications can be approved (current status: ${seller.status}).`,
        409,
        "INVALID_SELLER_TRANSITION",
      );
    }
    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.seller.update({
        where: { id: seller.id },
        data: {
          status: "APPROVED",
          approvedAt: now,
          reviewedAt: now,
          reviewedById: adminId,
          rejectionReason: null,
          suspensionReason: null,
        },
      });
      const role = await tx.role.findUnique({ where: { code: "SELLER" } });
      if (role) {
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: seller.userId, roleId: role.id } },
          create: { userId: seller.userId, roleId: role.id },
          update: {},
        });
      }
      return next;
    });
    await notify({
      userId: seller.userId,
      category: "support",
      type: "SELLER_APPLICATION_APPROVED",
      title: "Your seller account is approved",
      body: `Congratulations! ${seller.businessName} is now an approved seller on ShopKart. You can submit products for review.`,
      data: { sellerId: seller.id },
    });
    return serializeSeller(updated);
  }

  if (input.action === "REJECT") {
    if (seller.status !== "PENDING") {
      throw new AppError("Only pending applications can be rejected.", 409, "INVALID_SELLER_TRANSITION");
    }
    if (!reason) throw new AppError("Provide a reason for rejecting the application", 422, "REASON_REQUIRED");
    const updated = await prisma.seller.update({
      where: { id: seller.id },
      data: {
        status: "REJECTED",
        rejectionReason: reason,
        reviewedAt: now,
        reviewedById: adminId,
      },
    });
    await notify({
      userId: seller.userId,
      category: "support",
      type: "SELLER_APPLICATION_REJECTED",
      title: "Your seller application needs changes",
      body: `Your seller application for ${seller.businessName} was not approved. Reason: ${reason}. You can update your details and re-apply.`,
      data: { sellerId: seller.id },
    });
    return serializeSeller(updated);
  }

  if (input.action === "SUSPEND") {
    if (seller.status !== "APPROVED") {
      throw new AppError("Only approved sellers can be suspended.", 409, "INVALID_SELLER_TRANSITION");
    }
    if (!reason) throw new AppError("Provide a reason for suspending the seller", 422, "REASON_REQUIRED");
    const updated = await prisma.seller.update({
      where: { id: seller.id },
      data: { status: "SUSPENDED", suspensionReason: reason, reviewedAt: now, reviewedById: adminId },
    });
    invalidateCatalogCache();
    await notify({
      userId: seller.userId,
      category: "security",
      type: "SELLER_ACCOUNT_SUSPENDED",
      title: "Your seller account has been suspended",
      body: `Your seller account for ${seller.businessName} has been suspended. Reason: ${reason}. Contact support for assistance.`,
      data: { sellerId: seller.id },
    });
    return serializeSeller(updated);
  }

  if (input.action === "REINSTATE") {
    if (seller.status !== "SUSPENDED") {
      throw new AppError("Only suspended sellers can be reinstated.", 409, "INVALID_SELLER_TRANSITION");
    }
    const updated = await prisma.seller.update({
      where: { id: seller.id },
      data: { status: "APPROVED", suspensionReason: null, reviewedAt: now, reviewedById: adminId },
    });
    invalidateCatalogCache();
    await notify({
      userId: seller.userId,
      category: "support",
      type: "SELLER_ACCOUNT_REINSTATED",
      title: "Your seller account is active again",
      body: `${seller.businessName} has been reinstated. Your listings are visible to shoppers again.`,
      data: { sellerId: seller.id },
    });
    return serializeSeller(updated);
  }

  if (!reason) throw new AppError("Provide a reason for closing the seller account", 422, "REASON_REQUIRED");
  const updated = await prisma.seller.update({
    where: { id: seller.id },
    data: { status: "CLOSED", suspensionReason: reason, reviewedAt: now, reviewedById: adminId },
  });
  invalidateCatalogCache();
  await notify({
    userId: seller.userId,
    category: "security",
    type: "SELLER_ACCOUNT_CLOSED",
    title: "Your seller account has been closed",
    body: `Your seller account for ${seller.businessName} has been closed. Reason: ${reason}.`,
    data: { sellerId: seller.id },
  });
  return serializeSeller(updated);
}

// ---------------------------------------------------------------- seller products

const sellerProductInclude = {
  images: { orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }] },
  variants: { orderBy: { id: "asc" as const } },
  category: { select: { id: true, name: true, slug: true } },
  brand: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.ProductInclude;

type SellerProductRecord = Prisma.ProductGetPayload<{ include: typeof sellerProductInclude }>;

function totalStockOf(variants: Array<{ stockQuantity: number; isActive: boolean }>) {
  return variants.reduce((sum, v) => sum + (v.isActive ? v.stockQuantity : 0), 0);
}

export function serializeSellerProduct(product: SellerProductRecord) {
  return {
    id: product.id,
    sellerId: product.sellerId,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    description: product.description,
    categoryId: product.categoryId,
    category: product.category,
    brandId: product.brandId,
    brand: product.brand,
    price: Number(product.price),
    discountPrice: product.discountPrice === null ? null : Number(product.discountPrice),
    currentPrice: Number(product.currentPrice),
    currency: product.currency,
    status: product.status,
    approvalStatus: product.approvalStatus,
    rejectionReason: product.rejectionReason,
    submittedAt: product.submittedAt,
    approvedAt: product.approvedAt,
    isFeatured: product.isFeatured,
    weightGrams: product.weightGrams,
    specifications: product.specifications,
    ratingAvg: Number(product.ratingAvg),
    ratingCount: product.ratingCount,
    salesCount: product.salesCount,
    totalStock: totalStockOf(product.variants),
    images: product.images.map((img) => ({
      id: img.id,
      url: img.url,
      alt: img.alt,
      sortOrder: img.sortOrder,
      isPrimary: img.isPrimary,
    })),
    variants: product.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      title: v.title,
      size: v.size,
      color: v.color,
      model: v.model,
      material: v.material,
      storageCapacity: v.storageCapacity,
      priceOverride: v.priceOverride === null ? null : Number(v.priceOverride),
      stockQuantity: v.stockQuantity,
      lowStockThreshold: v.lowStockThreshold,
      isActive: v.isActive,
    })),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

async function loadOwnedProduct(sellerId: string, productId: string) {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: sellerProductInclude,
  });
  if (!product || product.sellerId !== sellerId) {
    throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
  }
  return product;
}

function generateSellerSku(prefix: string) {
  return `${prefix}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

async function assertCategoryAndBrand(categoryId?: string, brandId?: string | null) {
  if (categoryId) {
    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
  }
  if (brandId) {
    const brand = await prisma.brand.findUnique({ where: { id: brandId } });
    if (!brand) throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  }
}

export async function listSellerProducts(
  userId: string,
  input: z.infer<typeof sellerProductQuerySchema>,
) {
  const seller = await requireSeller(userId);
  const where: Prisma.ProductWhereInput = { sellerId: seller.id };
  if (input.status) where.status = input.status;
  if (input.approvalStatus) where.approvalStatus = input.approvalStatus;
  if (input.search) {
    where.OR = [
      { name: { contains: input.search, mode: "insensitive" } },
      { sku: { contains: input.search, mode: "insensitive" } },
    ];
  }
  const skip = (input.page - 1) * input.pageSize;
  const [total, rows] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: input.pageSize,
      include: sellerProductInclude,
    }),
  ]);
  return {
    items: rows.map(serializeSellerProduct),
    total,
    page: input.page,
    pageSize: input.pageSize,
    totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
  };
}

export async function getSellerProduct(userId: string, productId: string) {
  const seller = await requireSeller(userId);
  const product = await loadOwnedProduct(seller.id, productId);
  return serializeSellerProduct(product);
}

export async function createSellerProduct(
  userId: string,
  input: z.infer<typeof sellerProductSchema>,
) {
  const seller = await requireApprovedSeller(userId);
  if (seller.agreementVersion !== SELLER_AGREEMENT_VERSION) {
    throw new AppError(
      "Accept the current seller agreement before creating products.",
      409,
      "AGREEMENT_REQUIRED",
    );
  }
  assertDiscount(input.price, input.discountPrice);
  await assertCategoryAndBrand(input.categoryId, input.brandId);

  const slug = await uniqueSlug(slugify(input.name));
  const sku = (input.sku || generateSellerSku("SLR")).toUpperCase();

  const variantInputs =
    input.variants.length > 0
      ? input.variants
      : [{ title: "Default", stockQuantity: 0, isActive: true } as z.infer<typeof sellerVariantSchema>];
  const variantSkus = variantInputs.map(
    (v, index) => (v.sku || `${sku}-V${index + 1}`).toUpperCase(),
  );
  if (new Set(variantSkus).size !== variantSkus.length) {
    throw new AppError("Variant SKUs must be unique", 422, "DUPLICATE_VARIANT_SKU");
  }

  const [productClash, variantClash] = await Promise.all([
    prisma.product.findUnique({ where: { sku }, select: { id: true } }),
    prisma.productVariant.findFirst({ where: { sku: { in: variantSkus } }, select: { id: true } }),
  ]);
  if (productClash) throw new AppError("A product with this SKU already exists", 409, "SKU_IN_USE");
  if (variantClash) throw new AppError("A variant with this SKU already exists", 409, "SKU_IN_USE");

  const created = await prisma.product.create({
    data: {
      name: input.name,
      slug,
      sku,
      description: input.description,
      categoryId: input.categoryId,
      brandId: input.brandId || null,
      price: input.price,
      discountPrice: input.discountPrice ?? null,
      currentPrice: input.discountPrice ?? input.price,
      status: "DRAFT",
      sellerId: seller.id,
      approvalStatus: "NOT_SUBMITTED",
      weightGrams: input.weightGrams ?? null,
      specifications: (input.specifications ?? undefined) as Prisma.InputJsonValue | undefined,
      images: {
        create: (input.images ?? []).map((img, index) => ({
          url: img.url,
          alt: img.alt ?? null,
          sortOrder: img.sortOrder ?? index,
          isPrimary: img.isPrimary ?? index === 0,
        })),
      },
      variants: {
        create: variantInputs.map((v, index) => ({
          sku: variantSkus[index],
          title: v.title ?? "Default",
          size: v.size ?? null,
          color: v.color ?? null,
          model: v.model ?? null,
          material: v.material ?? null,
          storageCapacity: v.storageCapacity ?? null,
          priceOverride: v.priceOverride ?? null,
          stockQuantity: v.stockQuantity ?? 0,
          lowStockThreshold: v.lowStockThreshold ?? 5,
          isActive: v.isActive ?? true,
        })),
      },
    },
    include: sellerProductInclude,
  });
  invalidateCatalogCache();
  return serializeSellerProduct(created);
}

export async function updateSellerProduct(
  userId: string,
  productId: string,
  input: z.infer<typeof sellerProductUpdateSchema>,
) {
  const seller = await requireApprovedSeller(userId);
  const existing = await loadOwnedProduct(seller.id, productId);
  if (existing.status === "ARCHIVED") {
    throw new AppError("Archived products cannot be edited.", 409, "PRODUCT_ARCHIVED");
  }

  const price = input.price ?? Number(existing.price);
  const discountPrice =
    input.discountPrice !== undefined
      ? input.discountPrice
      : existing.discountPrice
        ? Number(existing.discountPrice)
        : null;
  assertDiscount(price, discountPrice);
  await assertCategoryAndBrand(input.categoryId, input.brandId);
  if (input.sku && input.sku.toUpperCase() !== existing.sku) {
    const clash = await prisma.product.findUnique({
      where: { sku: input.sku.toUpperCase() },
      select: { id: true },
    });
    if (clash) throw new AppError("A product with this SKU already exists", 409, "SKU_IN_USE");
  }

  const data: Prisma.ProductUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.sku !== undefined) data.sku = input.sku.toUpperCase();
  if (input.description !== undefined) data.description = input.description;
  if (input.categoryId !== undefined) data.category = { connect: { id: input.categoryId } };
  if (input.brandId !== undefined) {
    data.brand = input.brandId ? { connect: { id: input.brandId } } : { disconnect: true };
  }
  if (input.price !== undefined) data.price = input.price;
  if (input.discountPrice !== undefined) data.discountPrice = input.discountPrice;
  data.currentPrice = discountPrice ?? price;
  if (input.weightGrams !== undefined) data.weightGrams = input.weightGrams;
  if (input.specifications !== undefined) {
    data.specifications = (input.specifications ?? Prisma.DbNull) as Prisma.InputJsonValue;
  }

  const editResetsApproval = existing.approvalStatus === "APPROVED";
  if (editResetsApproval) {
    data.approvalStatus = "PENDING";
    data.status = "INACTIVE";
    data.submittedAt = new Date();
    data.approvedAt = null;
    data.approvedById = null;
    data.rejectionReason = null;
  } else if (existing.approvalStatus === "PENDING") {
    data.submittedAt = new Date();
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.images !== undefined) {
      await tx.productImage.deleteMany({ where: { productId } });
      await tx.productImage.createMany({
        data: input.images.map((img, index) => ({
          productId,
          url: img.url,
          alt: img.alt ?? null,
          sortOrder: img.sortOrder ?? index,
          isPrimary: img.isPrimary ?? index === 0,
        })),
      });
    }
    if (input.variants !== undefined) {
      const productSku = (input.sku ?? existing.sku).toUpperCase();
      for (const [index, variant] of input.variants.entries()) {
        if (variant.id) {
          const owned = existing.variants.find((v) => v.id === variant.id);
          if (!owned) {
            throw new AppError("Variant does not belong to this product", 404, "VARIANT_NOT_FOUND");
          }
          await tx.productVariant.update({
            where: { id: variant.id },
            data: {
              ...(variant.sku !== undefined ? { sku: variant.sku.toUpperCase() } : {}),
              title: variant.title,
              ...(variant.size !== undefined ? { size: variant.size } : {}),
              ...(variant.color !== undefined ? { color: variant.color } : {}),
              ...(variant.model !== undefined ? { model: variant.model } : {}),
              ...(variant.material !== undefined ? { material: variant.material } : {}),
              ...(variant.storageCapacity !== undefined
                ? { storageCapacity: variant.storageCapacity }
                : {}),
              ...(variant.priceOverride !== undefined
                ? { priceOverride: variant.priceOverride }
                : {}),
              ...(variant.stockQuantity !== undefined
                ? { stockQuantity: variant.stockQuantity }
                : {}),
              ...(variant.lowStockThreshold !== undefined
                ? { lowStockThreshold: variant.lowStockThreshold }
                : {}),
              ...(variant.isActive !== undefined ? { isActive: variant.isActive } : {}),
            },
          });
        } else {
          const sku = (
            variant.sku ?? `${productSku}-V${index + 1}-${randomBytes(2).toString("hex")}`
          ).toUpperCase();
          const clash = await tx.productVariant.findUnique({ where: { sku }, select: { id: true } });
          if (clash) throw new AppError("A variant with this SKU already exists", 409, "SKU_IN_USE");
          await tx.productVariant.create({
            data: {
              productId,
              sku,
              title: variant.title,
              size: variant.size ?? null,
              color: variant.color ?? null,
              model: variant.model ?? null,
              material: variant.material ?? null,
              storageCapacity: variant.storageCapacity ?? null,
              priceOverride: variant.priceOverride ?? null,
              stockQuantity: variant.stockQuantity ?? 0,
              lowStockThreshold: variant.lowStockThreshold ?? 5,
              isActive: variant.isActive ?? true,
            },
          });
        }
      }
    }
    return tx.product.update({
      where: { id: productId },
      data,
      include: sellerProductInclude,
    });
  });
  invalidateCatalogCache();
  return serializeSellerProduct(updated);
}

export async function submitSellerProduct(userId: string, productId: string) {
  const seller = await requireApprovedSeller(userId);
  if (seller.agreementVersion !== SELLER_AGREEMENT_VERSION) {
    throw new AppError(
      "Accept the current seller agreement before submitting products.",
      409,
      "AGREEMENT_REQUIRED",
    );
  }
  const product = await loadOwnedProduct(seller.id, productId);
  if (product.approvalStatus !== "NOT_SUBMITTED" && product.approvalStatus !== "REJECTED") {
    throw new AppError(
      product.approvalStatus === "PENDING"
        ? "This product is already awaiting review."
        : "This product is already approved.",
      409,
      "INVALID_PRODUCT_SUBMISSION",
    );
  }
  if (product.images.length === 0) {
    throw new AppError("Add at least one product image before submitting.", 422, "IMAGE_REQUIRED");
  }
  const activeVariants = product.variants.filter((v) => v.isActive);
  if (activeVariants.length === 0) {
    throw new AppError("Add at least one active variant before submitting.", 422, "VARIANT_REQUIRED");
  }
  if (Number(product.price) <= 0) {
    throw new AppError("Set a price greater than zero before submitting.", 422, "PRICE_REQUIRED");
  }
  const updated = await prisma.product.update({
    where: { id: product.id },
    data: {
      approvalStatus: "PENDING",
      submittedAt: new Date(),
      rejectionReason: null,
    },
    include: sellerProductInclude,
  });
  await notifyAdmins({
    category: "support",
    type: "SELLER_PRODUCT_SUBMITTED",
    title: "Seller product awaiting review",
    body: `${seller.businessName} submitted "${product.name}" for approval.`,
    data: { productId: product.id, sellerId: seller.id },
  });
  return serializeSellerProduct(updated);
}

export async function deleteSellerProduct(userId: string, productId: string) {
  const seller = await requireApprovedSeller(userId);
  const product = await loadOwnedProduct(seller.id, productId);
  const orderCount = await prisma.orderItem.count({ where: { productId: product.id } });
  if (orderCount > 0) {
    const archived = await prisma.product.update({
      where: { id: product.id },
      data: { status: "INACTIVE" },
      include: sellerProductInclude,
    });
    invalidateCatalogCache();
    return {
      message: "Product archived. Orders keep their history.",
      archived: true,
      product: serializeSellerProduct(archived),
    };
  }
  await prisma.product.delete({ where: { id: product.id } });
  invalidateCatalogCache();
  return { message: "Product deleted", archived: false, product: null };
}

export async function adjustSellerVariantStock(
  userId: string,
  productId: string,
  variantId: string,
  input: z.infer<typeof variantStockSchema>,
) {
  const seller = await requireApprovedSeller(userId);
  const product = await loadOwnedProduct(seller.id, productId);
  const variant = product.variants.find((v) => v.id === variantId);
  if (!variant) throw new AppError("Variant not found", 404, "VARIANT_NOT_FOUND");
  await prisma.$transaction(async (tx) => {
    const before = variant.stockQuantity;
    const after = input.stockQuantity;
    await tx.productVariant.update({
      where: { id: variant.id },
      data: {
        stockQuantity: after,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.lowStockThreshold !== undefined
          ? { lowStockThreshold: input.lowStockThreshold }
          : {}),
      },
    });
    if (after !== before) {
      await tx.stockMovement.create({
        data: {
          variantId: variant.id,
          type: "ADJUSTMENT",
          quantityDelta: after - before,
          quantityBefore: before,
          quantityAfter: after,
          reason: "Seller inventory update",
          reference: `SELLER:${seller.id}`,
          userId,
        },
      });
    }
  });
  invalidateCatalogCache();
  const updated = await loadOwnedProduct(seller.id, productId);
  return serializeSellerProduct(updated);
}

// ---------------------------------------------------------------- admin seller products

export async function listSellerProductsAdmin(
  input: z.infer<typeof adminSellerProductQuerySchema>,
) {
  const where: Prisma.ProductWhereInput = { sellerId: { not: null } };
  if (input.approvalStatus !== "ALL") where.approvalStatus = input.approvalStatus;
  if (input.search) {
    where.OR = [
      { name: { contains: input.search, mode: "insensitive" } },
      { sku: { contains: input.search, mode: "insensitive" } },
      { seller: { businessName: { contains: input.search, mode: "insensitive" } } },
    ];
  }
  const skip = (input.page - 1) * input.pageSize;
  const [total, rows] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: input.pageSize,
      include: {
        ...sellerProductInclude,
        seller: { select: { id: true, businessName: true, slug: true, status: true } },
      },
    }),
  ]);
  return {
    items: rows.map((product) => ({
      ...serializeSellerProduct(product),
      seller: product.seller,
    })),
    total,
    page: input.page,
    pageSize: input.pageSize,
    totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
  };
}

export async function decideSellerProduct(
  adminId: string,
  productId: string,
  input: z.infer<typeof sellerProductDecisionSchema>,
) {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      seller: { select: { id: true, userId: true, businessName: true } },
    },
  });
  if (!product || !product.seller) {
    throw new AppError("Seller product not found", 404, "PRODUCT_NOT_FOUND");
  }
  if (product.approvalStatus !== "PENDING") {
    throw new AppError(
      "Only products pending review can be approved or rejected.",
      409,
      "INVALID_PRODUCT_TRANSITION",
    );
  }
  const now = new Date();
  if (input.action === "APPROVE") {
    const updated = await prisma.product.update({
      where: { id: product.id },
      data: {
        approvalStatus: "APPROVED",
        status: "ACTIVE",
        approvedAt: now,
        approvedById: adminId,
        rejectionReason: null,
        publishedAt: product.publishedAt ?? now,
      },
    });
    invalidateCatalogCache();
    await notify({
      userId: product.seller.userId,
      category: "support",
      type: "SELLER_PRODUCT_APPROVED",
      title: "Your product is live",
      body: `"${product.name}" was approved and is now visible on ShopKart.`,
      data: { productId: product.id },
    });
    return { id: updated.id, approvalStatus: updated.approvalStatus, status: updated.status };
  }
  const reason = input.reason?.trim();
  if (!reason) throw new AppError("Provide a reason for rejecting the product", 422, "REASON_REQUIRED");
  const updated = await prisma.product.update({
    where: { id: product.id },
    data: {
      approvalStatus: "REJECTED",
      status: "INACTIVE",
      rejectionReason: reason,
      approvedAt: null,
      approvedById: null,
    },
  });
  invalidateCatalogCache();
  await notify({
    userId: product.seller.userId,
    category: "support",
    type: "SELLER_PRODUCT_REJECTED",
    title: "Your product needs changes",
    body: `"${product.name}" was not approved. Reason: ${reason}. Edit the listing and submit it again.`,
    data: { productId: product.id },
  });
  return { id: updated.id, approvalStatus: updated.approvalStatus, status: updated.status };
}

// ---------------------------------------------------------------- seller orders

const sellerOrderInclude = {
  order: {
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      customerName: true,
      email: true,
      phone: true,
      status: true,
      paymentMethod: true,
      paymentStatus: true,
      currency: true,
      subtotal: true,
      couponDiscount: true,
      deliveryFee: true,
      grandTotal: true,
      amountPaid: true,
      shippingAddress: true,
      deliveryInstructions: true,
      notes: true,
      placedAt: true,
      trackingNumber: true,
    },
  },
  items: { orderBy: { createdAt: "asc" as const } },
  shipment: {
    include: {
      events: { orderBy: { createdAt: "desc" as const } },
      rider: {
        select: { id: true, fullName: true, phone: true, vehicleType: true, vehiclePlate: true },
      },
    },
  },
  handoverLogs: { orderBy: { createdAt: "desc" as const } },
} satisfies Prisma.SellerOrderInclude;

type SellerOrderRecord = Prisma.SellerOrderGetPayload<{ include: typeof sellerOrderInclude }>;

function allowedSellerActions(so: SellerOrderRecord): string[] {
  const actions: string[] = [];
  if (["CONFIRMED", "PROCESSING"].includes(so.status)) actions.push("ADVANCE");
  if (so.status === "PACKED") actions.push("HANDOVER");
  if (
    so.handoverMethod === "SELLER_DELIVERY" &&
    ["DISPATCHED", "OUT_FOR_DELIVERY"].includes(so.status)
  ) {
    actions.push("MARK_DELIVERED");
  }
  if (["CONFIRMED", "PROCESSING", "PACKED"].includes(so.status)) actions.push("CANCEL");
  return actions;
}

export function toSellerOrderView(so: SellerOrderRecord) {
  const due = Number(so.grandTotal);
  return {
    id: so.id,
    code: so.code,
    status: so.status,
    statusLabel: orderStatusLabel(so.status),
    currency: so.currency,
    subtotal: Number(so.subtotal),
    couponDiscount: Number(so.couponDiscount),
    taxTotal: Number(so.taxTotal),
    deliveryFee: Number(so.deliveryFee),
    grandTotal: due,
    commissionTotal: Number(so.commissionTotal),
    netEarning: Number(so.netEarning),
    handoverMethod: so.handoverMethod,
    handoverMethodLabel: so.handoverMethod ? HANDOVER_LABELS[so.handoverMethod] : null,
    handedOverAt: so.handedOverAt,
    handoverNote: so.handoverNote,
    trackingNumber: so.trackingNumber,
    dispatchedAt: so.dispatchedAt,
    deliveredAt: so.deliveredAt,
    completedAt: so.completedAt,
    cancelledAt: so.cancelledAt,
    cancelReason: so.cancelReason,
    createdAt: so.createdAt,
    allowedActions: allowedSellerActions(so),
    order: {
      id: so.order.id,
      orderNumber: so.order.orderNumber,
      status: so.order.status,
      statusLabel: orderStatusLabel(so.order.status),
      paymentMethod: so.order.paymentMethod,
      paymentStatus: so.order.paymentStatus,
      currency: so.order.currency,
      grandTotal: Number(so.order.grandTotal),
      amountPaid: Number(so.order.amountPaid),
      placedAt: so.order.placedAt,
      trackingNumber: so.order.trackingNumber,
      deliveryInstructions: so.order.deliveryInstructions,
      notes: so.order.notes,
    },
    customer: {
      name: so.order.customerName,
      email: so.order.email,
      phone: so.order.phone,
      shippingAddress: so.order.shippingAddress,
    },
    items: so.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      productName: item.productName,
      productSlug: item.productSlug,
      variantTitle: item.variantTitle,
      sku: item.sku,
      image: item.image,
      unitPrice: Number(item.unitPrice),
      quantity: item.quantity,
      lineTotal: Number(item.lineTotal),
      commissionRate: item.commissionRate === null ? null : Number(item.commissionRate),
      commissionAmount:
        item.commissionAmount === null ? null : Number(item.commissionAmount),
      sellerEarning: item.sellerEarning === null ? null : Number(item.sellerEarning),
    })),
    shipment: so.shipment
      ? {
          id: so.shipment.id,
          trackingNumber: so.shipment.trackingNumber,
          status: so.shipment.status,
          statusLabel: deliveryStatusLabel(so.shipment.status),
          methodName: so.shipment.methodName,
          recipientName: so.shipment.recipientName,
          destination: so.shipment.destination,
          attempts: so.shipment.attempts,
          failureReason: so.shipment.failureReason,
          dispatchDate: so.shipment.dispatchDate,
          deliveredAt: so.shipment.deliveredAt,
          codCollected: so.shipment.codCollected === null ? null : Number(so.shipment.codCollected),
          rider: so.shipment.rider,
          events: so.shipment.events.map((event) => ({
            id: event.id,
            status: event.status,
            description: event.description,
            location: event.location,
            createdAt: event.createdAt,
          })),
        }
      : null,
    handoverLogs: so.handoverLogs.map((log) => ({
      id: log.id,
      method: log.method,
      methodLabel: HANDOVER_LABELS[log.method] ?? log.method,
      note: log.note,
      proofUrl: log.proofUrl,
      parcelCount: log.parcelCount,
      createdAt: log.createdAt,
    })),
  };
}

export async function listSellerOrders(
  userId: string,
  input: z.infer<typeof sellerOrderQuerySchema>,
) {
  const seller = await requireSeller(userId);
  const where: Prisma.SellerOrderWhereInput = { sellerId: seller.id };
  if (input.status) where.status = input.status;
  if (input.search) {
    where.OR = [
      { code: { contains: input.search, mode: "insensitive" } },
      { trackingNumber: { contains: input.search, mode: "insensitive" } },
      { order: { orderNumber: { contains: input.search, mode: "insensitive" } } },
      { order: { customerName: { contains: input.search, mode: "insensitive" } } },
    ];
  }
  const skip = (input.page - 1) * input.pageSize;
  const [total, rows] = await Promise.all([
    prisma.sellerOrder.count({ where }),
    prisma.sellerOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: input.pageSize,
      include: sellerOrderInclude,
    }),
  ]);
  return {
    items: rows.map(toSellerOrderView),
    total,
    page: input.page,
    pageSize: input.pageSize,
    totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
  };
}

async function loadOwnedSellerOrder(sellerId: string, sellerOrderId: string) {
  const so = await prisma.sellerOrder.findUnique({
    where: { id: sellerOrderId },
    include: sellerOrderInclude,
  });
  if (!so || so.sellerId !== sellerId) {
    throw new AppError("Order not found", 404, "SELLER_ORDER_NOT_FOUND");
  }
  return so;
}

export async function getSellerOrder(userId: string, sellerOrderId: string) {
  const seller = await requireSeller(userId);
  return toSellerOrderView(await loadOwnedSellerOrder(seller.id, sellerOrderId));
}

export async function updateSellerOrderStatus(
  userId: string,
  sellerOrderId: string,
  input: z.infer<typeof sellerProductStatusSchema>,
) {
  const seller = await requireApprovedSeller(userId);
  const so = await prisma.sellerOrder.findUnique({
    where: { id: sellerOrderId },
    include: {
      items: { select: { productId: true, variantId: true, quantity: true } },
      order: {
        select: {
          id: true,
          orderNumber: true,
          paymentMethod: true,
          paymentStatus: true,
          grandTotal: true,
          amountPaid: true,
        },
      },
      shipment: { select: { id: true } },
    },
  });
  if (!so || so.sellerId !== seller.id) {
    throw new AppError("Order not found", 404, "SELLER_ORDER_NOT_FOUND");
  }
  if (so.status === "CANCELLED") {
    throw new AppError("This order was cancelled.", 409, "SELLER_ORDER_CANCELLED");
  }

  if (input.status === "DELIVERED") {
    if (so.handoverMethod !== "SELLER_DELIVERY") {
      throw new AppError(
        "Only self-delivered parcels can be marked delivered here.",
        422,
        "SELF_DELIVERY_REQUIRED",
      );
    }
    if (!["DISPATCHED", "OUT_FOR_DELIVERY"].includes(so.status)) {
      throw new AppError("Hand the parcel over before marking it delivered.", 409, "INVALID_ORDER_TRANSITION");
    }
    if (
      so.order.paymentMethod !== "CASH_ON_DELIVERY" &&
      so.order.paymentStatus !== "SUCCESSFUL" &&
      Number(so.order.grandTotal) > 0
    ) {
      throw new AppError(
        "Payment for this order has not been confirmed yet.",
        409,
        "ORDER_UNPAID",
      );
    }
    const now = new Date();
    await prisma.$transaction(
      async (tx) => {
        const shipmentData: Prisma.ShipmentUpdateInput = { status: "DELIVERED", deliveredAt: now };
        if (input.note) shipmentData.proofNote = input.note;
        const order = await tx.order.findUniqueOrThrow({
          where: { id: so.orderId },
          select: { id: true, paymentMethod: true, paymentStatus: true, grandTotal: true, amountPaid: true },
        });
        if (order.paymentMethod === "CASH_ON_DELIVERY") {
          const due = Number(so.grandTotal);
          const collected =
            input.cashReceived !== null && input.cashReceived !== undefined
              ? Math.min(Number(input.cashReceived), due)
              : due;
          shipmentData.codCollected = collected;
          if (order.paymentStatus !== "SUCCESSFUL") {
            const newPaid = roundMoney(
              Math.min(Number(order.grandTotal), Number(order.amountPaid) + due),
            );
            await tx.order.update({
              where: { id: order.id },
              data: {
                amountPaid: newPaid,
                ...(newPaid >= Number(order.grandTotal) - 0.005
                  ? { paymentStatus: "SUCCESSFUL" as const }
                  : {}),
              },
            });
          }
        }
        if (so.shipment) {
          await tx.shipment.update({ where: { id: so.shipment.id }, data: shipmentData });
          await tx.deliveryEvent.create({
            data: {
              shipmentId: so.shipment.id,
              status: "DELIVERED",
              description: input.note || `Delivered by seller (${so.code})`,
              createdById: userId,
            },
          });
        }
        await tx.sellerOrder.update({
          where: { id: so.id },
          data: { status: "DELIVERED", deliveredAt: now },
        });
        await creditSellerOrderEarning(tx, so.id, userId);
        await syncMasterOrderStatus(tx, so.orderId, userId);
      },
      { timeout: 15000 },
    );
    return toSellerOrderView(await loadOwnedSellerOrder(seller.id, so.id));
  }

  const target = input.status;
  const allowedFrom: Record<"PROCESSING" | "PACKED", OrderStatus[]> = {
    PROCESSING: ["CONFIRMED"],
    PACKED: ["CONFIRMED", "PROCESSING"],
  };
  if (!allowedFrom[target].includes(so.status)) {
    throw new AppError(
      `Cannot move this order from ${orderStatusLabel(so.status)} to ${orderStatusLabel(target)}.`,
      409,
      "INVALID_ORDER_TRANSITION",
    );
  }
  if (
    so.order.paymentMethod !== "CASH_ON_DELIVERY" &&
    so.order.paymentStatus !== "SUCCESSFUL" &&
    Number(so.order.grandTotal) > 0
  ) {
    throw new AppError(
      "This order has not been paid yet. Wait for payment confirmation before processing.",
      409,
      "ORDER_UNPAID",
    );
  }
  await prisma.$transaction(async (tx) => {
    await tx.sellerOrder.update({ where: { id: so.id }, data: { status: target } });
    if (so.shipment) {
      await tx.deliveryEvent.create({
        data: {
          shipmentId: so.shipment.id,
          status: "PENDING",
          description: input.note || `Seller marked parcel ${orderStatusLabel(target).toLowerCase()} (${so.code})`,
          createdById: userId,
        },
      });
    }
    await syncMasterOrderStatus(tx, so.orderId, userId);
  });
  return toSellerOrderView(await loadOwnedSellerOrder(seller.id, so.id));
}

export async function recordSellerHandover(
  userId: string,
  sellerOrderId: string,
  input: z.infer<typeof sellerHandoverSchema>,
) {
  const seller = await requireApprovedSeller(userId);
  const so = await prisma.sellerOrder.findUnique({
    where: { id: sellerOrderId },
    include: { shipment: { select: { id: true } } },
  });
  if (!so || so.sellerId !== seller.id) {
    throw new AppError("Order not found", 404, "SELLER_ORDER_NOT_FOUND");
  }
  if (so.status !== "PACKED") {
    throw new AppError(
      "Mark the parcel as packed before recording handover.",
      409,
      "ORDER_NOT_PACKED",
    );
  }
  const now = new Date();
  const label = HANDOVER_LABELS[input.method] ?? input.method;
  const note = input.note?.trim() || null;
  await prisma.$transaction(async (tx) => {
    await tx.sellerOrder.update({
      where: { id: so.id },
      data: {
        status: "DISPATCHED",
        handoverMethod: input.method,
        handedOverAt: now,
        handoverNote: note,
        dispatchedAt: now,
      },
    });
    await tx.sellerHandoverLog.create({
      data: {
        sellerOrderId: so.id,
        method: input.method,
        note,
        proofUrl: normalizeUrl(input.proofUrl),
        parcelCount: input.parcelCount ?? 1,
        createdById: userId,
      },
    });
    if (so.shipment) {
      await tx.shipment.update({
        where: { id: so.shipment.id },
        data: {
          status: "DISPATCHED",
          dispatchDate: now,
          methodName: label,
        },
      });
      await tx.deliveryEvent.create({
        data: {
          shipmentId: so.shipment.id,
          status: "DISPATCHED",
          description: `${label} recorded for parcel ${so.code}${note ? ` — ${note}` : ""}`,
          createdById: userId,
        },
      });
    }
    await syncMasterOrderStatus(tx, so.orderId, userId);
  });

  await notifyAdmins({
    category: "orderUpdates",
    type: "SELLER_PARCEL_DISPATCHED",
    title: "Seller parcel handed over",
    body: `${seller.businessName} handed over parcel ${so.code} (${label}).`,
    data: { sellerOrderId: so.id },
  });
  return toSellerOrderView(await loadOwnedSellerOrder(seller.id, so.id));
}

export async function cancelSellerOrder(
  userId: string,
  sellerOrderId: string,
  input: z.infer<typeof sellerCancelSchema>,
) {
  const seller = await requireApprovedSeller(userId);
  const so = await prisma.sellerOrder.findUnique({
    where: { id: sellerOrderId },
    include: {
      items: {
        select: { productId: true, variantId: true, quantity: true },
      },
      order: {
        select: {
          id: true,
          orderNumber: true,
          userId: true,
          email: true,
          phone: true,
          customerName: true,
          paymentMethod: true,
          paymentStatus: true,
          amountPaid: true,
        },
      },
      shipment: { select: { id: true } },
    },
  });
  if (!so || so.sellerId !== seller.id) {
    throw new AppError("Order not found", 404, "SELLER_ORDER_NOT_FOUND");
  }
  if (!["CONFIRMED", "PROCESSING", "PACKED"].includes(so.status)) {
    throw new AppError(
      "Orders can only be cancelled before handover. Contact ShopKart support for parcels already in transit.",
      409,
      "ORDER_CANNOT_CANCEL",
    );
  }
  const now = new Date();
  const refundAmount = roundMoney(
    Math.min(Number(so.grandTotal), Math.max(0, Number(so.order.amountPaid))),
  );
  const needsRefund =
    refundAmount > 0 &&
    ["SUCCESSFUL", "PARTIALLY_REFUNDED"].includes(so.order.paymentStatus);

  let refundReference: string | null = null;
  await prisma.$transaction(
    async (tx) => {
      await restoreOrderItemsStock(tx, so.items, {
        reference: `${so.code}:CANCEL`,
        reason: `Seller cancelled parcel ${so.code}: ${input.reason}`,
        actorId: userId,
        movementType: "RELEASE",
      });
      await tx.sellerOrder.update({
        where: { id: so.id },
        data: {
          status: "CANCELLED",
          cancelledAt: now,
          cancelReason: input.reason,
        },
      });
      if (so.shipment) {
        await tx.shipment.update({
          where: { id: so.shipment.id },
          data: { status: "CANCELLED", failureReason: `Cancelled by seller: ${input.reason}` },
        });
        await tx.deliveryEvent.create({
          data: {
            shipmentId: so.shipment.id,
            status: "CANCELLED",
            description: `Cancelled by seller: ${input.reason}`,
            createdById: userId,
          },
        });
      }
      if (needsRefund) {
        const payment = await tx.payment.findFirst({
          where: { orderId: so.orderId, status: "SUCCESSFUL" },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        });
        const refund = await createRefund(
          {
            orderId: so.orderId,
            paymentId: payment?.id ?? null,
            amount: refundAmount,
            reason: `Seller cancelled parcel ${so.code}: ${input.reason}`,
            destination: "Original payment method",
            requestedById: userId,
          },
          tx,
        );
        refundReference = refund.reference;
      }
      await syncMasterOrderStatus(tx, so.orderId, userId);
    },
    { timeout: 15000 },
  );
  invalidateCatalogCache();

  await notify({
    userId: so.order.userId,
    email: so.order.userId ? undefined : so.order.email,
    phone: so.order.userId ? undefined : so.order.phone,
    category: "orderUpdates",
    type: "SELLER_ORDER_CANCELLED",
    title: "Part of your order was cancelled",
    body: `${seller.businessName} cancelled parcel ${so.code} of order ${so.order.orderNumber}. Reason: ${input.reason}.${
      refundReference ? " A refund has been requested and is being processed." : ""
    }`,
    data: { orderId: so.orderId, sellerOrderId: so.id, refundReference },
  });
  await notifyAdmins({
    category: "orderUpdates",
    type: "SELLER_ORDER_CANCELLED",
    title: "Seller cancelled a parcel",
    body: `${seller.businessName} cancelled parcel ${so.code} of order ${so.order.orderNumber}. Reason: ${input.reason}.`,
    data: { orderId: so.orderId, sellerOrderId: so.id, refundReference },
  });
  return toSellerOrderView(await loadOwnedSellerOrder(seller.id, so.id));
}

// ---------------------------------------------------------------- finance

function toPayoutView(payout: {
  id: string;
  reference: string;
  amount: Prisma.Decimal;
  currency: string;
  status: string;
  accountSnapshot: unknown;
  sellerNote: string | null;
  adminNote: string | null;
  failureReason: string | null;
  decidedAt: Date | null;
  processedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: payout.id,
    reference: payout.reference,
    amount: Number(payout.amount),
    currency: payout.currency,
    status: payout.status,
    accountSnapshot: payout.accountSnapshot,
    sellerNote: payout.sellerNote,
    adminNote: payout.adminNote,
    failureReason: payout.failureReason,
    decidedAt: payout.decidedAt,
    processedAt: payout.processedAt,
    createdAt: payout.createdAt,
  };
}

function toLedgerView(entry: {
  id: string;
  type: string;
  amount: Prisma.Decimal;
  balanceAfter: Prisma.Decimal;
  currency: string;
  reference: string;
  note: string | null;
  sellerOrderId: string | null;
  createdAt: Date;
}) {
  return {
    id: entry.id,
    type: entry.type,
    amount: Number(entry.amount),
    balanceAfter: Number(entry.balanceAfter),
    currency: entry.currency,
    reference: entry.reference,
    note: entry.note,
    sellerOrderId: entry.sellerOrderId,
    createdAt: entry.createdAt,
  };
}

export async function getSellerFinance(userId: string) {
  const seller = await requireSeller(userId);
  const [balance, ledger, payouts, pendingAgg, pendingPayoutAgg, completedAgg, allAgg] =
    await Promise.all([
      sellerBalance(seller.id),
      prisma.sellerLedgerEntry.findMany({
        where: { sellerId: seller.id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.sellerPayout.findMany({
        where: { sellerId: seller.id },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.sellerOrder.aggregate({
        where: {
          sellerId: seller.id,
          status: { in: ["CONFIRMED", "PROCESSING", "PACKED", "DISPATCHED", "OUT_FOR_DELIVERY"] },
        },
        _sum: { netEarning: true },
      }),
      prisma.sellerPayout.aggregate({
        where: { sellerId: seller.id, status: { in: ["REQUESTED", "APPROVED", "PROCESSING"] } },
        _sum: { amount: true },
      }),
      prisma.sellerOrder.aggregate({
        where: { sellerId: seller.id, status: { in: ["DELIVERED", "COMPLETED"] } },
        _sum: { netEarning: true, grandTotal: true, commissionTotal: true },
      }),
      prisma.sellerOrder.aggregate({
        where: { sellerId: seller.id, status: { not: "CANCELLED" } },
        _sum: { grandTotal: true, commissionTotal: true, netEarning: true },
        _count: { _all: true },
      }),
    ]);
  const account = await prisma.sellerPayoutAccount.findUnique({ where: { sellerId: seller.id } });
  return {
    balance,
    pendingClearance: roundMoney(Number(pendingAgg._sum.netEarning ?? 0)),
    lifetimeNetEarned: roundMoney(Number(completedAgg._sum.netEarning ?? 0)),
    totalSales: roundMoney(Number(allAgg._sum.grandTotal ?? 0)),
    totalCommission: roundMoney(Number(allAgg._sum.commissionTotal ?? 0)),
    netOrderValue: roundMoney(Number(allAgg._sum.netEarning ?? 0)),
    orderCount: allAgg._count._all,
    pendingPayouts: roundMoney(Number(pendingPayoutAgg._sum.amount ?? 0)),
    minPayoutAmount: MIN_PAYOUT_AMOUNT,
    payoutAccount: account ? serializePayoutAccount(account) : null,
    ledger: ledger.map(toLedgerView),
    payouts: payouts.map(toPayoutView),
  };
}

export async function getSellerPayoutAccount(userId: string) {
  const seller = await requireSeller(userId);
  const account = await prisma.sellerPayoutAccount.findUnique({
    where: { sellerId: seller.id },
  });
  return {
    account: account ? serializePayoutAccount(account) : null,
    providers: PAYOUT_PROVIDERS.map((p) => ({ value: p, label: PAYOUT_PROVIDER_LABELS[p] })),
  };
}

function otpIdentifierFor(seller: {
  businessEmail: string | null;
  businessPhone: string;
  user: { email: string | null; phone: string | null };
}): { identifier: string; channel: "email" | "phone" } {
  const email = seller.businessEmail || seller.user.email;
  if (email) return { identifier: email.toLowerCase(), channel: "email" };
  const phone = seller.businessPhone || seller.user.phone;
  if (phone) return { identifier: phone, channel: "phone" };
  throw new AppError(
    "Add an email address or phone number to your profile before verifying payouts.",
    422,
    "CONTACT_REQUIRED",
  );
}

function maskIdentifier(identifier: string, channel: "email" | "phone") {
  if (channel === "email") {
    const [name, domain] = identifier.split("@");
    if (!domain) return identifier;
    return `${name.slice(0, 2)}***@${domain}`;
  }
  return `${identifier.slice(0, 3)}***${identifier.slice(-2)}`;
}

export async function requestPayoutAccountChange(
  userId: string,
  input: z.infer<typeof payoutAccountSchema>,
) {
  const seller = await requireApprovedSeller(userId);
  const { identifier, channel } = otpIdentifierFor(seller);
  const existing = await prisma.sellerPayoutAccount.findUnique({
    where: { sellerId: seller.id },
  });
  const normalized = {
    provider: input.provider,
    accountName: input.accountName,
    accountNumber: input.accountNumber,
    branchName: input.branchName || null,
  };
  let account;
  if (!existing || !existing.verified) {
    account = await prisma.sellerPayoutAccount.upsert({
      where: { sellerId: seller.id },
      create: {
        sellerId: seller.id,
        ...normalized,
        verified: false,
        pendingChange: Prisma.DbNull,
        otpRequestedAt: new Date(),
      },
      update: {
        ...normalized,
        verified: false,
        verifiedAt: null,
        pendingChange: Prisma.DbNull,
        otpRequestedAt: new Date(),
      },
    });
  } else {
    account = await prisma.sellerPayoutAccount.update({
      where: { sellerId: seller.id },
      data: {
        pendingChange: normalized as Prisma.InputJsonValue,
        otpRequestedAt: new Date(),
      },
    });
  }
  const issued = await issueOtp({
    userId: seller.userId,
    identifier,
    purpose: "SELLER_PAYOUT_VERIFY",
    channel,
  });
  return {
    account: serializePayoutAccount(account),
    otpSentTo: maskIdentifier(identifier, channel),
    channel,
    expiresAt: issued.expiresAt,
    ...devOtpPayload(issued),
  };
}

export async function verifyPayoutAccountChange(
  userId: string,
  input: z.infer<typeof payoutVerifySchema>,
) {
  const seller = await requireApprovedSeller(userId);
  const account = await prisma.sellerPayoutAccount.findUnique({
    where: { sellerId: seller.id },
  });
  if (!account) {
    throw new AppError("Set up a payout account first.", 404, "PAYOUT_ACCOUNT_NOT_FOUND");
  }
  const { identifier } = otpIdentifierFor(seller);
  await verifyOtp({
    identifier,
    purposes: ["SELLER_PAYOUT_VERIFY"],
    code: input.code,
    token: input.token,
  });
  const pending = parsePendingChange(account.pendingChange);
  const updated = await prisma.sellerPayoutAccount.update({
    where: { sellerId: seller.id },
    data: pending
      ? {
          provider: pending.provider,
          accountName: pending.accountName,
          accountNumber: pending.accountNumber,
          branchName: pending.branchName,
          verified: true,
          verifiedAt: new Date(),
          pendingChange: Prisma.DbNull,
        }
      : { verified: true, verifiedAt: new Date(), pendingChange: Prisma.DbNull },
  });
  await notify({
    userId: seller.userId,
    category: "security",
    type: "SELLER_PAYOUT_ACCOUNT_VERIFIED",
    title: "Payout account verified",
    body: `Your payout account ending ${updated.accountNumber.slice(-4)} is now verified for payouts.`,
    data: { sellerId: seller.id },
  });
  return serializePayoutAccount(updated);
}

export async function requestSellerPayout(
  userId: string,
  input: z.infer<typeof payoutRequestSchema>,
) {
  const seller = await requireApprovedSeller(userId);
  const amount = roundMoney(input.amount);
  if (amount < MIN_PAYOUT_AMOUNT) {
    throw new AppError(
      `The minimum payout request is UGX ${MIN_PAYOUT_AMOUNT.toLocaleString()}.`,
      422,
      "PAYOUT_BELOW_MINIMUM",
    );
  }
  const account = await prisma.sellerPayoutAccount.findUnique({
    where: { sellerId: seller.id },
  });
  if (!account || !account.verified) {
    throw new AppError(
      "Verify your payout account before requesting a payout.",
      409,
      "PAYOUT_ACCOUNT_UNVERIFIED",
    );
  }
  const open = await prisma.sellerPayout.count({
    where: { sellerId: seller.id, status: { in: ["REQUESTED", "APPROVED", "PROCESSING"] } },
  });
  if (open > 0) {
    throw new AppError(
      "You already have a payout request being processed. Wait for it to be completed.",
      409,
      "PAYOUT_ALREADY_OPEN",
    );
  }
  const payout = await prisma.$transaction(async (tx) => {
    const balance = await sellerBalance(seller.id, tx);
    if (amount > balance) {
      throw new AppError(
        `Your available balance is UGX ${balance.toLocaleString()}.`,
        422,
        "INSUFFICIENT_BALANCE",
        { balance },
      );
    }
    const reference = newReference("SPAY");
    const created = await tx.sellerPayout.create({
      data: {
        reference,
        sellerId: seller.id,
        amount,
        currency: "UGX",
        status: "REQUESTED",
        accountSnapshot: {
          provider: account.provider,
          accountName: account.accountName,
          accountNumber: account.accountNumber,
          branchName: account.branchName,
          verifiedAt: account.verifiedAt,
        },
        sellerNote: input.note?.trim() || null,
      },
    });
    await addLedgerEntry(tx, {
      sellerId: seller.id,
      type: "PAYOUT",
      amount: -amount,
      currency: "UGX",
      reference: `PAYOUT:${created.reference}`,
      note: `Payout request ${created.reference}`,
      createdById: userId,
    });
    return created;
  });
  await notifyAdmins({
    category: "support",
    type: "SELLER_PAYOUT_REQUESTED",
    title: "New seller payout request",
    body: `${seller.businessName} requested a payout of UGX ${amount.toLocaleString()} (${payout.reference}).`,
    data: { payoutId: payout.id, sellerId: seller.id },
  });
  return toPayoutView(payout);
}

// ---------------------------------------------------------------- dashboard, reviews, reports

export async function getSellerDashboard(userId: string) {
  const seller = await requireSeller(userId);
  const [
    productCount,
    activeProductCount,
    pendingApprovalCount,
    rejectedCount,
    variantCandidates,
    statusGroups,
    recentRows,
    activeAgg,
    allAgg,
    deliveredAgg,
    balance,
    ratingAgg,
    openPayoutCount,
  ] = await Promise.all([
    prisma.product.count({ where: { sellerId: seller.id } }),
    prisma.product.count({
      where: { sellerId: seller.id, status: "ACTIVE", approvalStatus: "APPROVED" },
    }),
    prisma.product.count({ where: { sellerId: seller.id, approvalStatus: "PENDING" } }),
    prisma.product.count({ where: { sellerId: seller.id, approvalStatus: "REJECTED" } }),
    prisma.productVariant.findMany({
      where: { product: { sellerId: seller.id, status: "ACTIVE" }, isActive: true },
      orderBy: { stockQuantity: "asc" },
      take: 40,
      include: { product: { select: { id: true, name: true, slug: true } } },
    }),
    prisma.sellerOrder.groupBy({
      by: ["status"],
      where: { sellerId: seller.id },
      _count: { _all: true },
    }),
    prisma.sellerOrder.findMany({
      where: { sellerId: seller.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: sellerOrderInclude,
    }),
    prisma.sellerOrder.aggregate({
      where: {
        sellerId: seller.id,
        status: { in: ["CONFIRMED", "PROCESSING", "PACKED", "DISPATCHED", "OUT_FOR_DELIVERY"] },
      },
      _sum: { netEarning: true },
      _count: { _all: true },
    }),
    prisma.sellerOrder.aggregate({
      where: { sellerId: seller.id, status: { not: "CANCELLED" } },
      _sum: { grandTotal: true, commissionTotal: true, netEarning: true },
      _count: { _all: true },
    }),
    prisma.sellerOrder.aggregate({
      where: { sellerId: seller.id, status: { in: ["DELIVERED", "COMPLETED"] } },
      _sum: { netEarning: true },
      _count: { _all: true },
    }),
    sellerBalance(seller.id),
    prisma.product.aggregate({
      where: { sellerId: seller.id },
      _avg: { ratingAvg: true },
      _sum: { ratingCount: true },
    }),
    prisma.sellerPayout.count({
      where: { sellerId: seller.id, status: { in: ["REQUESTED", "APPROVED", "PROCESSING"] } },
    }),
  ]);

  const countByStatus = new Map(statusGroups.map((g) => [g.status, g._count._all]));
  const lowStock = variantCandidates
    .filter((v) => v.stockQuantity <= v.lowStockThreshold)
    .slice(0, 10)
    .map((v) => ({
      variantId: v.id,
      productId: v.productId,
      productName: v.product.name,
      productSlug: v.product.slug,
      sku: v.sku,
      title: v.title,
      stockQuantity: v.stockQuantity,
      lowStockThreshold: v.lowStockThreshold,
    }));
  return {
    seller: toSellerOwnView(seller),
    products: {
      total: productCount,
      active: activeProductCount,
      pendingApproval: pendingApprovalCount,
      rejected: rejectedCount,
    },
    orders: {
      total: statusGroups.reduce((sum, g) => sum + g._count._all, 0),
      byStatus: Object.fromEntries(countByStatus),
      needsAction:
        (countByStatus.get("CONFIRMED") ?? 0) +
        (countByStatus.get("PROCESSING") ?? 0) +
        (countByStatus.get("PACKED") ?? 0),
      inTransit:
        (countByStatus.get("DISPATCHED") ?? 0) +
        (countByStatus.get("OUT_FOR_DELIVERY") ?? 0),
      delivered: (countByStatus.get("DELIVERED") ?? 0) + (countByStatus.get("COMPLETED") ?? 0),
      cancelled: countByStatus.get("CANCELLED") ?? 0,
    },
    sales: {
      lifetimeSales: roundMoney(Number(allAgg._sum.grandTotal ?? 0)),
      lifetimeCommission: roundMoney(Number(allAgg._sum.commissionTotal ?? 0)),
      lifetimeNet: roundMoney(Number(allAgg._sum.netEarning ?? 0)),
      totalOrders: allAgg._count._all,
      deliveredNet: roundMoney(Number(deliveredAgg._sum.netEarning ?? 0)),
      inProgressNet: roundMoney(Number(activeAgg._sum.netEarning ?? 0)),
      inProgressOrders: activeAgg._count._all,
    },
    balance,
    openPayoutCount,
    rating: {
      average: Number(ratingAgg._avg.ratingAvg ?? 0),
      count: ratingAgg._sum.ratingCount ?? 0,
    },
    lowStock,
    recentOrders: recentRows.map(toSellerOrderView),
  };
}

export async function listSellerReviews(
  userId: string,
  input: z.infer<typeof sellerPageQuerySchema>,
) {
  const seller = await requireSeller(userId);
  const where: Prisma.ReviewWhereInput = { product: { sellerId: seller.id } };
  const skip = (input.page - 1) * input.pageSize;
  const [total, rows, stats] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: input.pageSize,
      include: {
        product: { select: { id: true, name: true, slug: true } },
        user: { select: { fullName: true } },
      },
    }),
    prisma.review.groupBy({
      by: ["rating"],
      where: { product: { sellerId: seller.id }, status: "APPROVED" },
      _count: { _all: true },
    }),
  ]);
  const distribution: Record<string, number> = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
  let count = 0;
  let weighted = 0;
  for (const row of stats) {
    distribution[String(row.rating)] = row._count._all;
    count += row._count._all;
    weighted += row.rating * row._count._all;
  }
  return {
    items: rows.map((review) => ({
      id: review.id,
      rating: review.rating,
      title: review.title,
      body: review.body,
      images: review.images,
      status: review.status,
      verifiedPurchase: review.verifiedPurchase,
      adminReply: review.adminReply,
      createdAt: review.createdAt,
      product: review.product,
      customer: review.user.fullName,
    })),
    total,
    page: input.page,
    pageSize: input.pageSize,
    totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
    stats: {
      count,
      average: count > 0 ? Math.round((weighted / count) * 100) / 100 : 0,
      distribution,
    },
  };
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function getSellerSalesReport(
  userId: string,
  input: z.infer<typeof sellerReportQuerySchema>,
) {
  const seller = await requireSeller(userId);
  const now = new Date();
  const to = input.to ? new Date(`${input.to}T23:59:59.999Z`) : now;
  const from = input.from
    ? new Date(`${input.from}T00:00:00.000Z`)
    : new Date(to.getTime() - 29 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from.getTime() > to.getTime()) {
    throw new AppError("Choose a valid date range", 422, "INVALID_DATE_RANGE");
  }
  const rows = await prisma.sellerOrder.findMany({
    where: {
      sellerId: seller.id,
      createdAt: { gte: from, lte: to },
      status: { not: "CANCELLED" },
    },
    orderBy: { createdAt: "asc" },
    include: {
      order: { select: { orderNumber: true, paymentMethod: true, paymentStatus: true } },
      items: { select: { quantity: true } },
    },
  });
  const byDay = new Map<
    string,
    { date: string; orders: number; units: number; grossSales: number; commission: number; netEarnings: number }
  >();
  let totalOrders = 0;
  let totalUnits = 0;
  let grossSales = 0;
  let discounts = 0;
  let commission = 0;
  let netEarnings = 0;
  const lineItems = rows.map((so) => {
    const units = so.items.reduce((sum, item) => sum + item.quantity, 0);
    const gross = roundMoney(Number(so.subtotal));
    const discount = roundMoney(Number(so.couponDiscount));
    const commissionTotal = roundMoney(Number(so.commissionTotal));
    const net = roundMoney(Number(so.netEarning));
    totalOrders += 1;
    totalUnits += units;
    grossSales += gross;
    discounts += discount;
    commission += commissionTotal;
    netEarnings += net;
    const key = dayKey(so.createdAt);
    const day = byDay.get(key) ?? {
      date: key,
      orders: 0,
      units: 0,
      grossSales: 0,
      commission: 0,
      netEarnings: 0,
    };
    day.orders += 1;
    day.units += units;
    day.grossSales += gross;
    day.commission += commissionTotal;
    day.netEarnings += net;
    byDay.set(key, day);
    return {
      parcelCode: so.code,
      orderNumber: so.order.orderNumber,
      placedAt: so.createdAt.toISOString(),
      status: so.status,
      paymentMethod: so.order.paymentMethod,
      paymentStatus: so.order.paymentStatus,
      units,
      grossSales: gross,
      discount,
      commission: commissionTotal,
      netEarnings: net,
      currency: so.currency,
    };
  });
  return {
    seller: { id: seller.id, businessName: seller.businessName },
    range: { from: from.toISOString(), to: to.toISOString() },
    summary: {
      totalOrders,
      totalUnits,
      grossSales: roundMoney(grossSales),
      discounts: roundMoney(discounts),
      commission: roundMoney(commission),
      netEarnings: roundMoney(netEarnings),
      currency: "UGX",
    },
    byDay: Array.from(byDay.values()).map((day) => ({
      ...day,
      grossSales: roundMoney(day.grossSales),
      commission: roundMoney(day.commission),
      netEarnings: roundMoney(day.netEarnings),
    })),
    lineItems,
  };
}

export function sellerReportToCsv(report: Awaited<ReturnType<typeof getSellerSalesReport>>) {
  const header = [
    "Parcel code",
    "Order number",
    "Placed at",
    "Status",
    "Payment method",
    "Payment status",
    "Units",
    "Gross sales (UGX)",
    "Discount (UGX)",
    "Commission (UGX)",
    "Net earnings (UGX)",
  ];
  const escape = (value: string | number) => {
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const lines = [header.join(",")];
  for (const row of report.lineItems) {
    lines.push(
      [
        row.parcelCode,
        row.orderNumber,
        row.placedAt,
        row.status,
        row.paymentMethod,
        row.paymentStatus,
        row.units,
        row.grossSales,
        row.discount,
        row.commission,
        row.netEarnings,
      ]
        .map(escape)
        .join(","),
    );
  }
  return lines.join("\n");
}

// ---------------------------------------------------------------- admin commissions

export async function listCommissionRulesAdmin() {
  const rules = await prisma.sellerCommissionRule.findMany({
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    include: {
      seller: { select: { id: true, businessName: true, slug: true } },
      category: { select: { id: true, name: true, slug: true } },
    },
  });
  return rules.map((rule) => ({
    id: rule.id,
    sellerId: rule.sellerId,
    seller: rule.seller,
    categoryId: rule.categoryId,
    category: rule.category,
    rate: Number(rule.rate),
    isActive: rule.isActive,
    effectiveFrom: rule.effectiveFrom,
    effectiveTo: rule.effectiveTo,
    note: rule.note,
    createdAt: rule.createdAt,
    updatedAt: rule.updatedAt,
  }));
}

function parseOptionalDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError("Enter a valid date", 422, "INVALID_DATE");
  }
  return date;
}

function assertRuleRange(effectiveFrom: Date | null, effectiveTo: Date | null) {
  if (effectiveFrom && effectiveTo && effectiveFrom.getTime() > effectiveTo.getTime()) {
    throw new AppError(
      "Effective from date must be before the effective to date",
      422,
      "INVALID_EFFECTIVE_RANGE",
    );
  }
}

export async function createCommissionRule(
  adminId: string,
  input: z.infer<typeof commissionRuleSchema>,
) {
  const sellerId = input.sellerId || null;
  const categoryId = input.categoryId || null;
  const effectiveFrom = parseOptionalDate(input.effectiveFrom);
  const effectiveTo = parseOptionalDate(input.effectiveTo);
  assertRuleRange(effectiveFrom, effectiveTo);
  if (sellerId) {
    const seller = await prisma.seller.findUnique({ where: { id: sellerId } });
    if (!seller) throw new AppError("Seller not found", 404, "SELLER_NOT_FOUND");
  }
  if (categoryId) {
    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
  }
  return prisma.sellerCommissionRule.create({
    data: {
      sellerId,
      categoryId,
      rate: input.rate,
      isActive: input.isActive ?? true,
      effectiveFrom,
      effectiveTo,
      note: input.note?.trim() || null,
      createdById: adminId,
    },
  });
}

export async function updateCommissionRule(
  ruleId: string,
  input: z.infer<typeof commissionRuleUpdateSchema>,
) {
  const existing = await prisma.sellerCommissionRule.findUnique({ where: { id: ruleId } });
  if (!existing) throw new AppError("Commission rule not found", 404, "COMMISSION_RULE_NOT_FOUND");
  const sellerId = input.sellerId !== undefined ? input.sellerId || null : existing.sellerId;
  const categoryId =
    input.categoryId !== undefined ? input.categoryId || null : existing.categoryId;
  const effectiveFrom =
    input.effectiveFrom !== undefined
      ? parseOptionalDate(input.effectiveFrom)
      : existing.effectiveFrom;
  const effectiveTo =
    input.effectiveTo !== undefined ? parseOptionalDate(input.effectiveTo) : existing.effectiveTo;
  assertRuleRange(effectiveFrom, effectiveTo);
  if (sellerId && sellerId !== existing.sellerId) {
    const seller = await prisma.seller.findUnique({ where: { id: sellerId } });
    if (!seller) throw new AppError("Seller not found", 404, "SELLER_NOT_FOUND");
  }
  if (categoryId && categoryId !== existing.categoryId) {
    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
  }
  return prisma.sellerCommissionRule.update({
    where: { id: ruleId },
    data: {
      sellerId,
      categoryId,
      ...(input.rate !== undefined ? { rate: input.rate } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      effectiveFrom,
      effectiveTo,
      ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
    },
  });
}

export async function deleteCommissionRule(ruleId: string) {
  const existing = await prisma.sellerCommissionRule.findUnique({ where: { id: ruleId } });
  if (!existing) throw new AppError("Commission rule not found", 404, "COMMISSION_RULE_NOT_FOUND");
  await prisma.sellerCommissionRule.delete({ where: { id: ruleId } });
  return { message: "Commission rule deleted" };
}

// ---------------------------------------------------------------- admin payouts

export const adminPayoutQuerySchema = z.object({
  status: z
    .enum(["REQUESTED", "APPROVED", "REJECTED", "PROCESSING", "PAID", "FAILED"])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminPayoutDecisionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "PROCESS", "MARK_PAID", "MARK_FAILED"]),
  note: z.string().trim().max(500).optional().nullable(),
});

export async function listSellerPayoutsAdmin(
  input: z.infer<typeof adminPayoutQuerySchema>,
) {
  const where: Prisma.SellerPayoutWhereInput = {};
  if (input.status) where.status = input.status;
  const skip = (input.page - 1) * input.pageSize;
  const [total, rows] = await Promise.all([
    prisma.sellerPayout.count({ where }),
    prisma.sellerPayout.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: input.pageSize,
      include: {
        seller: { select: { id: true, businessName: true, slug: true, status: true } },
      },
    }),
  ]);
  return {
    items: rows.map((payout) => ({
      ...toPayoutView(payout),
      seller: payout.seller,
    })),
    total,
    page: input.page,
    pageSize: input.pageSize,
    totalPages: Math.max(1, Math.ceil(total / input.pageSize)),
  };
}

export async function decideSellerPayout(
  adminId: string,
  payoutId: string,
  input: z.infer<typeof adminPayoutDecisionSchema>,
) {
  const payout = await prisma.sellerPayout.findUnique({
    where: { id: payoutId },
    include: { seller: { select: { id: true, userId: true, businessName: true } } },
  });
  if (!payout) throw new AppError("Payout not found", 404, "PAYOUT_NOT_FOUND");
  const note = input.note?.trim() || null;
  const now = new Date();
  const transitions: Record<typeof input.action, { from: string[]; to: string }> = {
    APPROVE: { from: ["REQUESTED"], to: "APPROVED" },
    REJECT: { from: ["REQUESTED", "APPROVED"], to: "REJECTED" },
    PROCESS: { from: ["APPROVED"], to: "PROCESSING" },
    MARK_PAID: { from: ["APPROVED", "PROCESSING"], to: "PAID" },
    MARK_FAILED: { from: ["APPROVED", "PROCESSING"], to: "FAILED" },
  };
  const transition = transitions[input.action];
  if (!transition.from.includes(payout.status)) {
    throw new AppError(
      `Cannot ${input.action.toLowerCase()} a payout in status ${payout.status}.`,
      409,
      "INVALID_PAYOUT_TRANSITION",
    );
  }
  if (input.action === "REJECT" && !note) {
    throw new AppError("Provide a reason for rejecting the payout", 422, "REASON_REQUIRED");
  }
  if (input.action === "MARK_FAILED" && !note) {
    throw new AppError("Provide a reason for the failed payout", 422, "REASON_REQUIRED");
  }
  const reverses = input.action === "REJECT" || input.action === "MARK_FAILED";
  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.sellerPayout.update({
      where: { id: payout.id },
      data: {
        status: transition.to as Prisma.SellerPayoutUpdateInput["status"],
        adminNote: note ?? payout.adminNote,
        failureReason:
          input.action === "MARK_FAILED" || input.action === "REJECT" ? note : payout.failureReason,
        decidedById: adminId,
        decidedAt: payout.decidedAt ?? now,
        processedAt: ["MARK_PAID", "MARK_FAILED"].includes(input.action) ? now : payout.processedAt,
      },
    });
    if (reverses) {
      await addLedgerEntry(tx, {
        sellerId: payout.sellerId,
        type: "PAYOUT_REVERSAL",
        amount: Number(payout.amount),
        currency: payout.currency,
        reference: `PAYOUT:${payout.reference}:REVERSAL`,
        note: `Payout ${payout.reference} ${input.action === "REJECT" ? "rejected" : "failed"}: ${note}`,
        createdById: adminId,
      });
    }
    return next;
  });
  const statusText = updated.status.toLowerCase().replaceAll("_", " ");
  await notify({
    userId: payout.seller.userId,
    category: "support",
    type: `SELLER_PAYOUT_${updated.status}`,
    title: `Payout ${statusText}`,
    body:
      `Your payout request ${payout.reference} of UGX ${Number(payout.amount).toLocaleString()} is now ${statusText}.` +
      (note ? ` Note: ${note}` : ""),
    data: { payoutId: payout.id },
  });
  await writeAudit({
    userId: adminId,
    action: "seller_payout_decided",
    entityType: "SellerPayout",
    entityId: payout.id,
    metadata: { action: input.action, reference: payout.reference },
  });
  return toPayoutView(updated);
}
