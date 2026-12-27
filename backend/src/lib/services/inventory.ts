import { z } from "zod";
import type { Prisma, StockMovementType } from "@prisma/client";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { invalidateCatalogCache } from "@/lib/cache";
import { roundMoney } from "@/lib/pricing";

export const adjustStockSchema = z.object({
  delta: z.coerce.number().int().refine((v) => v !== 0, "Delta must not be zero"),
  reason: z.string().trim().min(2).max(240),
  type: z
    .enum(["ADJUSTMENT", "DAMAGE", "RECEIPT", "RETURN", "RELEASE", "TRANSFER_IN", "TRANSFER_OUT"])
    .optional()
    .default("ADJUSTMENT"),
  location: z.string().trim().max(120).optional(),
  reference: z.string().trim().max(120).optional(),
});

export type StockAdjustmentInput = z.infer<typeof adjustStockSchema>;

export async function adjustStock(
  variantId: string,
  input: StockAdjustmentInput,
  userId?: string,
) {
  let restocked = false;
  const result = await prisma.$transaction(async (tx) => {
    const variant = await tx.productVariant.findUnique({
      where: { id: variantId },
      include: { product: { select: { name: true, sku: true } } },
    });
    if (!variant) throw new AppError("Product variant not found", 404, "VARIANT_NOT_FOUND");
    const before = variant.stockQuantity;
    restocked = before <= 0 && before + input.delta > 0;
    const after = before + input.delta;
    if (after < 0) {
      throw new AppError(
        `Adjustment would make stock negative (${before} available)`,
        409,
        "INSUFFICIENT_STOCK",
      );
    }
    await tx.productVariant.update({ where: { id: variantId }, data: { stockQuantity: after } });
    const movement = await tx.stockMovement.create({
      data: {
        variantId,
        type: input.type as StockMovementType,
        quantityDelta: input.delta,
        quantityBefore: before,
        quantityAfter: after,
        reason: input.reason,
        reference: input.reference || null,
        location: input.location || "Main warehouse",
        userId: userId ?? null,
      },
    });
    return {
      movement: {
        id: movement.id,
        type: movement.type,
        quantityDelta: movement.quantityDelta,
        quantityBefore: movement.quantityBefore,
        quantityAfter: movement.quantityAfter,
        reason: movement.reason,
        location: movement.location,
        createdAt: movement.createdAt,
      },
      variant: {
        id: variant.id,
        sku: variant.sku,
        title: variant.title,
        productName: variant.product.name,
        stockQuantity: after,
      },
    };
  });
  invalidateCatalogCache();
  if (restocked) {
    const { notifyWishlistBackInStock } = await import("@/lib/services/wishlist");
    notifyWishlistBackInStock(variantId).catch(() => undefined);
  }
  return result;
}

function stockStatus(quantity: number, threshold: number): "OUT_OF_STOCK" | "LOW_STOCK" | "IN_STOCK" {
  if (quantity <= 0) return "OUT_OF_STOCK";
  if (quantity <= threshold) return "LOW_STOCK";
  return "IN_STOCK";
}

export async function listInventory(options: {
  search?: string;
  lowOnly?: boolean;
  page?: number;
  pageSize?: number;
} = {}) {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 50));
  const where: Prisma.ProductVariantWhereInput = {};
  if (options.search) {
    where.OR = [
      { sku: { contains: options.search, mode: "insensitive" } },
      { title: { contains: options.search, mode: "insensitive" } },
      { product: { name: { contains: options.search, mode: "insensitive" } } },
    ];
  }
  if (options.lowOnly) {
    where.stockQuantity = { lte: 10 };
  }
  const [variants, total] = await Promise.all([
    prisma.productVariant.findMany({
      where,
      orderBy: [{ stockQuantity: "asc" }, { sku: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            sku: true,
            status: true,
            category: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.productVariant.count({ where }),
  ]);

  const allVariants = await prisma.productVariant.findMany({
    select: { stockQuantity: true, lowStockThreshold: true, costPrice: true, isActive: true },
  });
  let valuation = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  for (const v of allVariants) {
    if (!v.isActive) continue;
    valuation += v.stockQuantity * Number(v.costPrice ?? 0);
    if (v.stockQuantity <= 0) outOfStockCount += 1;
    else if (v.stockQuantity <= v.lowStockThreshold) lowStockCount += 1;
  }

  return {
    items: variants.map((v) => ({
      id: v.id,
      variantId: v.id,
      sku: v.sku,
      title: v.title,
      stockQuantity: v.stockQuantity,
      lowStockThreshold: v.lowStockThreshold,
      status: stockStatus(v.stockQuantity, v.lowStockThreshold),
      isActive: v.isActive,
      costPrice: v.costPrice !== null ? Number(v.costPrice) : null,
      product: {
        id: v.product.id,
        name: v.product.name,
        slug: v.product.slug,
        sku: v.product.sku,
        status: v.product.status,
        category: v.product.category,
      },
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
    summary: {
      valuation: roundMoney(valuation),
      lowStockCount,
      outOfStockCount,
    },
  };
}

export async function listStockMovements(options: {
  variantId?: string;
  take?: number;
} = {}) {
  const movements = await prisma.stockMovement.findMany({
    where: options.variantId ? { variantId: options.variantId } : undefined,
    orderBy: { createdAt: "desc" },
    take: Math.min(options.take ?? 100, 300),
    include: {
      variant: {
        select: { id: true, sku: true, title: true, product: { select: { name: true } } },
      },
    },
  });
  return movements.map((m) => ({
    id: m.id,
    variantId: m.variantId,
    variantSku: m.variant.sku,
    variantTitle: m.variant.title,
    productName: m.variant.product.name,
    type: m.type,
    quantityDelta: m.quantityDelta,
    quantityBefore: m.quantityBefore,
    quantityAfter: m.quantityAfter,
    reason: m.reason,
    reference: m.reference,
    location: m.location,
    createdAt: m.createdAt,
  }));
}

// ---------------------------------------------------------------- Suppliers

export const supplierSchema = z.object({
  name: z.string().trim().min(2).max(160),
  contactName: z.string().trim().max(120).optional().nullable(),
  email: z.string().trim().email().max(254).optional().nullable().or(z.literal("")),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});
export const updateSupplierSchema = supplierSchema.partial();

export async function listSuppliers() {
  const suppliers = await prisma.supplier.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { purchaseOrders: true } } },
  });
  return suppliers.map((s) => ({
    id: s.id,
    name: s.name,
    contactName: s.contactName,
    email: s.email,
    phone: s.phone,
    address: s.address,
    isActive: s.isActive,
    purchaseOrderCount: s._count.purchaseOrders,
  }));
}

export async function createSupplier(input: z.infer<typeof supplierSchema>, userId?: string) {
  const supplier = await prisma.supplier.create({
    data: {
      name: input.name,
      contactName: input.contactName || null,
      email: input.email || null,
      phone: input.phone || null,
      address: input.address || null,
      isActive: input.isActive,
    },
  });
  await writeAudit({ userId, action: "supplier_created", entityType: "Supplier", entityId: supplier.id });
  return supplier;
}

export async function updateSupplier(
  id: string,
  input: z.infer<typeof updateSupplierSchema>,
  userId?: string,
) {
  const existing = await prisma.supplier.findUnique({ where: { id } });
  if (!existing) throw new AppError("Supplier not found", 404, "SUPPLIER_NOT_FOUND");
  const data: Record<string, unknown> = {};
  for (const key of ["name", "contactName", "email", "phone", "address", "isActive"] as const) {
    if (input[key] !== undefined) {
      const value = input[key];
      data[key] = typeof value === "string" ? value || null : value;
    }
  }
  if (data.name === null) throw new AppError("Supplier name is required", 422, "INVALID_NAME");
  const supplier = await prisma.supplier.update({ where: { id }, data });
  await writeAudit({ userId, action: "supplier_updated", entityType: "Supplier", entityId: id });
  return supplier;
}

// ---------------------------------------------------------------- Purchase orders

export const purchaseOrderSchema = z.object({
  supplierId: z.string().trim().min(1),
  notes: z.string().trim().max(500).optional().nullable(),
  expectedAt: z.string().trim().optional().nullable(),
  items: z
    .array(
      z.object({
        variantId: z.string().trim().min(1),
        quantity: z.coerce.number().int().positive(),
        unitCost: z.coerce.number().nonnegative(),
      }),
    )
    .min(1),
});

export const receivePurchaseOrderSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        receivedQuantity: z.coerce.number().int().nonnegative(),
      }),
    )
    .min(1),
  note: z.string().trim().max(300).optional(),
});

const purchaseInclude = {
  supplier: { select: { id: true, name: true } },
  items: {
    include: {
      variant: {
        select: {
          id: true,
          sku: true,
          title: true,
          stockQuantity: true,
          product: { select: { name: true } },
        },
      },
    },
  },
} satisfies Prisma.PurchaseOrderInclude;

type PurchaseWithItems = Prisma.PurchaseOrderGetPayload<{ include: typeof purchaseInclude }>;

function toPurchaseView(po: PurchaseWithItems) {
  return {
    id: po.id,
    reference: po.reference,
    status: po.status,
    notes: po.notes,
    expectedAt: po.expectedAt,
    approvedAt: po.approvedAt,
    completedAt: po.completedAt,
    createdAt: po.createdAt,
    supplier: po.supplier,
    items: po.items.map((item) => ({
      id: item.id,
      variantId: item.variantId,
      variantSku: item.variant.sku,
      variantTitle: item.variant.title,
      productName: item.variant.product.name,
      currentStock: item.variant.stockQuantity,
      quantity: item.quantity,
      receivedQuantity: item.receivedQuantity,
      unitCost: Number(item.unitCost),
      lineTotal: roundMoney(Number(item.unitCost) * item.quantity),
    })),
  };
}

export async function listPurchaseOrders() {
  const orders = await prisma.purchaseOrder.findMany({
    orderBy: { createdAt: "desc" },
    include: purchaseInclude,
  });
  return orders.map(toPurchaseView);
}

export async function getPurchaseOrder(id: string) {
  const order = await prisma.purchaseOrder.findUnique({ where: { id }, include: purchaseInclude });
  if (!order) throw new AppError("Purchase order not found", 404, "PURCHASE_ORDER_NOT_FOUND");
  return toPurchaseView(order);
}

export async function createPurchaseOrder(
  input: z.infer<typeof purchaseOrderSchema>,
  userId?: string,
) {
  const supplier = await prisma.supplier.findUnique({ where: { id: input.supplierId } });
  if (!supplier || !supplier.isActive) {
    throw new AppError("Supplier not found or inactive", 404, "SUPPLIER_NOT_FOUND");
  }
  const variantIds = input.items.map((i) => i.variantId);
  const variants = await prisma.productVariant.findMany({ where: { id: { in: variantIds } } });
  if (variants.length !== new Set(variantIds).size) {
    throw new AppError("One or more variants were not found", 422, "VARIANT_NOT_FOUND");
  }
  const expectedAt = input.expectedAt ? new Date(input.expectedAt) : null;
  if (expectedAt && Number.isNaN(expectedAt.getTime())) {
    throw new AppError("expectedAt is not a valid date", 422, "INVALID_DATE");
  }
  const po = await prisma.purchaseOrder.create({
    data: {
      reference: `PO-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 9000 + 1000)}`,
      supplierId: input.supplierId,
      notes: input.notes || null,
      expectedAt,
      createdById: userId ?? null,
      items: {
        create: input.items.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
          unitCost: item.unitCost,
        })),
      },
    },
    include: purchaseInclude,
  });
  await writeAudit({
    userId,
    action: "purchase_order_created",
    entityType: "PurchaseOrder",
    entityId: po.id,
    metadata: { reference: po.reference },
  });
  return toPurchaseView(po);
}

export async function approvePurchaseOrder(id: string, userId?: string) {
  return prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({ where: { id } });
    if (!po) throw new AppError("Purchase order not found", 404, "PURCHASE_ORDER_NOT_FOUND");
    if (po.status !== "DRAFT") {
      throw new AppError("Only draft purchase orders can be approved", 409, "INVALID_STATUS");
    }
    const updated = await tx.purchaseOrder.update({
      where: { id },
      data: { status: "APPROVED", approvedAt: new Date() },
      include: purchaseInclude,
    });
    await writeAudit({
      userId,
      action: "purchase_order_approved",
      entityType: "PurchaseOrder",
      entityId: id,
      metadata: { reference: updated.reference },
    });
    return toPurchaseView(updated);
  });
}

export async function receivePurchaseOrder(
  id: string,
  input: z.infer<typeof receivePurchaseOrderSchema>,
  userId?: string,
) {
  const result = await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({ where: { id }, include: { items: true } });
    if (!po) throw new AppError("Purchase order not found", 404, "PURCHASE_ORDER_NOT_FOUND");
    if (po.status !== "APPROVED" && po.status !== "PARTIALLY_RECEIVED") {
      throw new AppError("Only approved purchase orders can receive goods", 409, "INVALID_STATUS");
    }
    for (const receipt of input.items) {
      const item = po.items.find((i) => i.id === receipt.itemId);
      if (!item) throw new AppError("Purchase order item not found", 404, "PO_ITEM_NOT_FOUND");
      if (receipt.receivedQuantity === 0) continue;
      const remaining = item.quantity - item.receivedQuantity;
      if (receipt.receivedQuantity > remaining) {
        throw new AppError(
          `Cannot receive more than ordered (${remaining} outstanding)`,
          422,
          "OVER_RECEIPT",
        );
      }
      const variant = await tx.productVariant.findUnique({ where: { id: item.variantId } });
      if (!variant) throw new AppError("Variant not found", 404, "VARIANT_NOT_FOUND");
      const before = variant.stockQuantity;
      const after = before + receipt.receivedQuantity;
      await tx.productVariant.update({
        where: { id: variant.id },
        data: { stockQuantity: after, ...(Number(item.unitCost) > 0 ? { costPrice: item.unitCost } : {}) },
      });
      await tx.stockMovement.create({
        data: {
          variantId: variant.id,
          type: "RECEIPT",
          quantityDelta: receipt.receivedQuantity,
          quantityBefore: before,
          quantityAfter: after,
          reason: input.note ? `PO receipt ${po.reference}: ${input.note}` : `PO receipt ${po.reference}`,
          reference: po.reference,
          userId: userId ?? null,
        },
      });
      await tx.purchaseOrderItem.update({
        where: { id: item.id },
        data: { receivedQuantity: { increment: receipt.receivedQuantity } },
      });
    }
    const refreshed = await tx.purchaseOrder.findUniqueOrThrow({ where: { id }, include: { items: true } });
    const fullyReceived = refreshed.items.every((i) => i.receivedQuantity >= i.quantity);
    const updated = await tx.purchaseOrder.update({
      where: { id },
      data: {
        status: fullyReceived ? "RECEIVED" : "PARTIALLY_RECEIVED",
        completedAt: fullyReceived ? new Date() : null,
      },
      include: purchaseInclude,
    });
    await writeAudit({
      userId,
      action: "purchase_order_received",
      entityType: "PurchaseOrder",
      entityId: id,
      metadata: { reference: updated.reference, status: updated.status },
    });
    return toPurchaseView(updated);
  });
  invalidateCatalogCache();
  return result;
}

// ---------------------------------------------------------------- Stock batches, expiry tracking & transfers

export const stockBatchSchema = z.object({
  variantId: z.string().trim().min(1),
  batchNumber: z.string().trim().min(1).max(80),
  location: z.string().trim().max(120).optional().default("Main warehouse"),
  quantity: z.coerce.number().int().min(0),
  costPrice: z.coerce.number().nonnegative().optional().nullable(),
  expiresAt: z.string().trim().optional().nullable(),
  receivedAt: z.string().trim().optional().nullable(),
});

export const stockBatchUpdateSchema = z.object({
  batchNumber: z.string().trim().min(1).max(80).optional(),
  location: z.string().trim().max(120).optional(),
  quantity: z.coerce.number().int().min(0).optional(),
  costPrice: z.coerce.number().nonnegative().optional().nullable(),
  expiresAt: z.string().trim().optional().nullable(),
});

const batchInclude = {
  variant: {
    select: {
      id: true,
      sku: true,
      title: true,
      stockQuantity: true,
      product: { select: { id: true, name: true, slug: true } },
    },
  },
} satisfies Prisma.StockBatchInclude;

type BatchRecord = Prisma.StockBatchGetPayload<{ include: typeof batchInclude }>;

function parseOptionalDate(value: string | null | undefined, field: string): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(`Invalid ${field}`, 422, "INVALID_DATE");
  }
  return date;
}

function toBatchView(batch: BatchRecord, now = new Date()) {
  let expiryStatus: "OK" | "EXPIRING_SOON" | "EXPIRED" = "OK";
  if (batch.expiresAt) {
    const diffDays = (batch.expiresAt.getTime() - now.getTime()) / 86_400_000;
    if (diffDays < 0) expiryStatus = "EXPIRED";
    else if (diffDays <= 30) expiryStatus = "EXPIRING_SOON";
  }
  return {
    id: batch.id,
    variantId: batch.variantId,
    productName: batch.variant.product.name,
    productSlug: batch.variant.product.slug,
    variantTitle: batch.variant.title,
    sku: batch.variant.sku,
    variantStock: batch.variant.stockQuantity,
    batchNumber: batch.batchNumber,
    location: batch.location,
    quantity: batch.quantity,
    costPrice: batch.costPrice !== null ? Number(batch.costPrice) : null,
    expiresAt: batch.expiresAt,
    expiryStatus,
    receivedAt: batch.receivedAt,
    createdAt: batch.createdAt,
    updatedAt: batch.updatedAt,
  };
}

export async function listStockBatches(options: {
  variantId?: string;
  location?: string;
  expiringWithinDays?: number;
  includeEmpty?: boolean;
} = {}) {
  const where: Prisma.StockBatchWhereInput = {};
  if (options.variantId) where.variantId = options.variantId;
  if (options.location) where.location = options.location;
  if (!options.includeEmpty) where.quantity = { gt: 0 };
  if (options.expiringWithinDays !== undefined) {
    const cutoff = new Date(Date.now() + options.expiringWithinDays * 86_400_000);
    where.expiresAt = { not: null, lte: cutoff };
  }
  const batches = await prisma.stockBatch.findMany({
    where,
    orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
    take: 500,
    include: batchInclude,
  });
  return batches.map((b) => toBatchView(b));
}

export async function createStockBatch(
  input: z.infer<typeof stockBatchSchema>,
  actorId?: string,
) {
  const expiresAt = parseOptionalDate(input.expiresAt, "expiry date");
  const receivedAt = parseOptionalDate(input.receivedAt, "received date") ?? new Date();
  const location = input.location || "Main warehouse";
  const batch = await prisma.$transaction(async (tx) => {
    const variant = await tx.productVariant.findUnique({
      where: { id: input.variantId },
      select: { id: true, stockQuantity: true },
    });
    if (!variant) throw new AppError("Product variant not found", 404, "VARIANT_NOT_FOUND");
    const created = await tx.stockBatch.create({
      data: {
        variantId: input.variantId,
        batchNumber: input.batchNumber,
        location,
        quantity: input.quantity,
        costPrice: input.costPrice ?? null,
        expiresAt,
        receivedAt,
      },
      include: batchInclude,
    });
    if (input.quantity > 0) {
      const before = variant.stockQuantity;
      const after = before + input.quantity;
      await tx.productVariant.update({ where: { id: variant.id }, data: { stockQuantity: after } });
      await tx.stockMovement.create({
        data: {
          variantId: variant.id,
          type: "RECEIPT",
          quantityDelta: input.quantity,
          quantityBefore: before,
          quantityAfter: after,
          reason: `Stock batch ${input.batchNumber} received`,
          reference: input.batchNumber,
          location,
          userId: actorId ?? null,
        },
      });
    }
    return created;
  });
  await writeAudit({
    userId: actorId,
    action: "stock_batch_created",
    entityType: "StockBatch",
    entityId: batch.id,
    metadata: { variantId: batch.variantId, batchNumber: batch.batchNumber, quantity: batch.quantity },
  });
  invalidateCatalogCache();
  return toBatchView(batch);
}

export async function updateStockBatch(
  id: string,
  input: z.infer<typeof stockBatchUpdateSchema>,
  actorId?: string,
) {
  const existing = await prisma.stockBatch.findUnique({ where: { id } });
  if (!existing) throw new AppError("Stock batch not found", 404, "BATCH_NOT_FOUND");
  const expiresAt =
    input.expiresAt !== undefined ? parseOptionalDate(input.expiresAt, "expiry date") : existing.expiresAt;
  const nextQty = input.quantity !== undefined ? input.quantity : existing.quantity;
  const delta = nextQty - existing.quantity;
  const updated = await prisma.$transaction(async (tx) => {
    if (delta !== 0) {
      const variant = await tx.productVariant.findUniqueOrThrow({
        where: { id: existing.variantId },
        select: { id: true, stockQuantity: true },
      });
      const after = variant.stockQuantity + delta;
      if (after < 0) {
        throw new AppError(
          `Adjustment would make stock negative (${variant.stockQuantity} available)`,
          409,
          "INSUFFICIENT_STOCK",
        );
      }
      await tx.productVariant.update({ where: { id: variant.id }, data: { stockQuantity: after } });
      await tx.stockMovement.create({
        data: {
          variantId: variant.id,
          type: "ADJUSTMENT",
          quantityDelta: delta,
          quantityBefore: variant.stockQuantity,
          quantityAfter: after,
          reason: `Batch ${existing.batchNumber} reconciled`,
          reference: existing.batchNumber,
          location: input.location ?? existing.location,
          userId: actorId ?? null,
        },
      });
    }
    return tx.stockBatch.update({
      where: { id },
      data: {
        ...(input.batchNumber !== undefined ? { batchNumber: input.batchNumber } : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.costPrice !== undefined ? { costPrice: input.costPrice } : {}),
        expiresAt,
        quantity: nextQty,
      },
      include: batchInclude,
    });
  });
  await writeAudit({
    userId: actorId,
    action: "stock_batch_updated",
    entityType: "StockBatch",
    entityId: id,
    metadata: { delta, quantity: nextQty },
  });
  invalidateCatalogCache();
  return toBatchView(updated);
}

export async function deleteStockBatch(id: string, actorId?: string) {
  const existing = await prisma.stockBatch.findUnique({ where: { id } });
  if (!existing) throw new AppError("Stock batch not found", 404, "BATCH_NOT_FOUND");
  await prisma.$transaction(async (tx) => {
    if (existing.quantity > 0) {
      const variant = await tx.productVariant.findUniqueOrThrow({
        where: { id: existing.variantId },
        select: { id: true, stockQuantity: true },
      });
      const after = Math.max(0, variant.stockQuantity - existing.quantity);
      await tx.productVariant.update({ where: { id: variant.id }, data: { stockQuantity: after } });
      await tx.stockMovement.create({
        data: {
          variantId: variant.id,
          type: "ADJUSTMENT",
          quantityDelta: after - variant.stockQuantity,
          quantityBefore: variant.stockQuantity,
          quantityAfter: after,
          reason: `Batch ${existing.batchNumber} removed`,
          reference: existing.batchNumber,
          location: existing.location,
          userId: actorId ?? null,
        },
      });
    }
    await tx.stockBatch.delete({ where: { id } });
  });
  await writeAudit({
    userId: actorId,
    action: "stock_batch_deleted",
    entityType: "StockBatch",
    entityId: id,
    metadata: { batchNumber: existing.batchNumber, quantity: existing.quantity },
  });
  invalidateCatalogCache();
  return { deleted: true, id };
}

export const stockTransferSchema = z.object({
  variantId: z.string().trim().min(1),
  fromLocation: z.string().trim().min(1).max(120),
  toLocation: z.string().trim().min(1).max(120),
  quantity: z.coerce.number().int().positive(),
  note: z.string().trim().max(300).optional().nullable(),
});

const transferInclude = {
  variant: {
    select: {
      id: true,
      sku: true,
      title: true,
      stockQuantity: true,
      product: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.StockTransferInclude;

type TransferRecord = Prisma.StockTransferGetPayload<{ include: typeof transferInclude }>;

function toTransferView(t: TransferRecord) {
  return {
    id: t.id,
    reference: t.reference,
    variantId: t.variantId,
    productName: t.variant.product.name,
    variantTitle: t.variant.title,
    sku: t.variant.sku,
    fromLocation: t.fromLocation,
    toLocation: t.toLocation,
    quantity: t.quantity,
    note: t.note,
    status: t.status,
    createdById: t.createdById,
    createdAt: t.createdAt,
    completedAt: t.completedAt,
  };
}

export async function listStockTransfers(options: { variantId?: string; location?: string } = {}) {
  const where: Prisma.StockTransferWhereInput = {};
  if (options.variantId) where.variantId = options.variantId;
  if (options.location) {
    where.OR = [{ fromLocation: options.location }, { toLocation: options.location }];
  }
  const transfers = await prisma.stockTransfer.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: transferInclude,
  });
  return transfers.map(toTransferView);
}

export async function createStockTransfer(
  input: z.infer<typeof stockTransferSchema>,
  actorId?: string,
) {
  const from = input.fromLocation.trim();
  const to = input.toLocation.trim();
  if (from.toLowerCase() === to.toLowerCase()) {
    throw new AppError("Source and destination locations must be different", 422, "SAME_LOCATION");
  }
  const reference = `TRF-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 9000 + 1000)}`;
  const transfer = await prisma.$transaction(async (tx) => {
    const variant = await tx.productVariant.findUnique({
      where: { id: input.variantId },
      select: { id: true, stockQuantity: true, sku: true },
    });
    if (!variant) throw new AppError("Product variant not found", 404, "VARIANT_NOT_FOUND");
    if (variant.stockQuantity < input.quantity) {
      throw new AppError(
        `Only ${variant.stockQuantity} unit(s) available to transfer`,
        409,
        "INSUFFICIENT_STOCK",
      );
    }
    const sourceBatches = await tx.stockBatch.findMany({
      where: { variantId: variant.id, location: from, quantity: { gt: 0 } },
      orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
    });
    const sourceTotal = sourceBatches.reduce((sum, b) => sum + b.quantity, 0);
    if (sourceTotal < input.quantity) {
      throw new AppError(
        `Location "${from}" only has ${sourceTotal} tracked unit(s) in batches. Receive or reconcile stock at that location first.`,
        409,
        "INSUFFICIENT_LOCATION_STOCK",
      );
    }
    let remaining = input.quantity;
    for (const batch of sourceBatches) {
      if (remaining <= 0) break;
      const take = Math.min(batch.quantity, remaining);
      await tx.stockBatch.update({
        where: { id: batch.id },
        data: { quantity: batch.quantity - take },
      });
      remaining -= take;
    }
    const target = await tx.stockBatch.findFirst({
      where: { variantId: variant.id, location: to, batchNumber: reference },
    });
    if (target) {
      await tx.stockBatch.update({
        where: { id: target.id },
        data: { quantity: target.quantity + input.quantity },
      });
    } else {
      await tx.stockBatch.create({
        data: {
          variantId: variant.id,
          batchNumber: reference,
          location: to,
          quantity: input.quantity,
          costPrice: sourceBatches[0]?.costPrice ?? null,
          expiresAt: sourceBatches[0]?.expiresAt ?? null,
        },
      });
    }
    await tx.stockMovement.create({
      data: {
        variantId: variant.id,
        type: "TRANSFER_OUT",
        quantityDelta: -input.quantity,
        quantityBefore: variant.stockQuantity,
        quantityAfter: variant.stockQuantity - input.quantity,
        reason: `Transfer to ${to}`,
        reference,
        location: from,
        userId: actorId ?? null,
      },
    });
    await tx.stockMovement.create({
      data: {
        variantId: variant.id,
        type: "TRANSFER_IN",
        quantityDelta: input.quantity,
        quantityBefore: variant.stockQuantity - input.quantity,
        quantityAfter: variant.stockQuantity,
        reason: `Transfer from ${from}`,
        reference,
        location: to,
        userId: actorId ?? null,
      },
    });
    return tx.stockTransfer.create({
      data: {
        reference,
        variantId: variant.id,
        fromLocation: from,
        toLocation: to,
        quantity: input.quantity,
        note: input.note || null,
        status: "COMPLETED",
        createdById: actorId ?? null,
        completedAt: new Date(),
      },
      include: transferInclude,
    });
  });
  await writeAudit({
    userId: actorId,
    action: "stock_transferred",
    entityType: "StockTransfer",
    entityId: transfer.id,
    metadata: {
      reference,
      variantId: transfer.variantId,
      from,
      to,
      quantity: input.quantity,
    },
  });
  return toTransferView(transfer);
}

export async function reconcileInventory(actorId?: string) {
  const variants = await prisma.productVariant.findMany({
    where: { batches: { some: {} } },
    select: {
      id: true,
      sku: true,
      stockQuantity: true,
      product: { select: { name: true } },
      batches: { select: { quantity: true } },
    },
    take: 1000,
  });
  const corrections: Array<{
    variantId: string;
    sku: string;
    productName: string;
    recordedStock: number;
    batchTotal: number;
    delta: number;
  }> = [];
  for (const variant of variants) {
    const batchTotal = variant.batches.reduce((sum, b) => sum + b.quantity, 0);
    const delta = batchTotal - variant.stockQuantity;
    if (delta === 0) continue;
    if (batchTotal < 0) continue;
    await prisma.$transaction(async (tx) => {
      await tx.productVariant.update({
        where: { id: variant.id },
        data: { stockQuantity: batchTotal },
      });
      await tx.stockMovement.create({
        data: {
          variantId: variant.id,
          type: "ADJUSTMENT",
          quantityDelta: delta,
          quantityBefore: variant.stockQuantity,
          quantityAfter: batchTotal,
          reason: "Stock reconciliation against batch quantities",
          reference: "RECONCILE",
          userId: actorId ?? null,
        },
      });
    });
    corrections.push({
      variantId: variant.id,
      sku: variant.sku,
      productName: variant.product.name,
      recordedStock: variant.stockQuantity,
      batchTotal,
      delta,
    });
  }
  await writeAudit({
    userId: actorId,
    action: "inventory_reconciled",
    entityType: "Inventory",
    metadata: { checked: variants.length, adjusted: corrections.length },
  });
  if (corrections.length > 0) invalidateCatalogCache();
  return { checked: variants.length, adjusted: corrections.length, corrections };
}
