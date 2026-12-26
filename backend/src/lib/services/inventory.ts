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
  const result = await prisma.$transaction(async (tx) => {
    const variant = await tx.productVariant.findUnique({
      where: { id: variantId },
      include: { product: { select: { name: true, sku: true } } },
    });
    if (!variant) throw new AppError("Product variant not found", 404, "VARIANT_NOT_FOUND");
    const before = variant.stockQuantity;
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
