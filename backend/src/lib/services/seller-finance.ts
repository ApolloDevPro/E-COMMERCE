import { Prisma, type OrderStatus, type SellerLedgerType } from "@prisma/client";
import { roundMoney } from "@/lib/pricing";

type Tx = Prisma.TransactionClient;

export const DEFAULT_COMMISSION_RATE = 10;

const ORDER_RANK: Partial<Record<OrderStatus, number>> = {
  CONFIRMED: 1,
  PROCESSING: 2,
  PACKED: 3,
  DISPATCHED: 4,
  OUT_FOR_DELIVERY: 5,
  DELIVERED: 6,
  COMPLETED: 7,
};

const RANK_STATUS: Record<number, OrderStatus> = {
  1: "CONFIRMED",
  2: "PROCESSING",
  3: "PACKED",
  4: "DISPATCHED",
  5: "OUT_FOR_DELIVERY",
  6: "DELIVERED",
  7: "COMPLETED",
};

export function allocateByWeight(
  total: number,
  parts: Array<{ key: string; weight: number }>,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const part of parts) result[part.key] = 0;
  const cents = Math.round(total * 100);
  const totalWeight = parts.reduce((sum, p) => sum + Math.max(0, p.weight), 0);
  if (cents <= 0 || totalWeight <= 0) return result;
  const floors: Array<{ key: string; cents: number; remainder: number }> = [];
  let allocated = 0;
  for (const part of parts) {
    const exact = (cents * Math.max(0, part.weight)) / totalWeight;
    const base = Math.floor(exact + 1e-9);
    allocated += base;
    floors.push({ key: part.key, cents: base, remainder: exact - base });
  }
  let residual = cents - allocated;
  const order = [...floors].sort((a, b) => b.remainder - a.remainder);
  let index = 0;
  while (residual > 0 && order.length > 0) {
    order[index % order.length].cents += 1;
    residual -= 1;
    index += 1;
  }
  for (const floor of floors) result[floor.key] = floor.cents / 100;
  return result;
}

export type CommissionRuleLite = {
  id: string;
  sellerId: string | null;
  categoryId: string | null;
  rate: number;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
};

export async function loadCommissionRules(
  tx: Tx,
  sellerIds: string[],
  now: Date = new Date(),
): Promise<CommissionRuleLite[]> {
  if (sellerIds.length === 0) return [];
  const rows = await tx.sellerCommissionRule.findMany({
    where: {
      isActive: true,
      OR: [{ sellerId: null }, { sellerId: { in: sellerIds } }],
    },
  });
  return rows
    .filter((r) => {
      if (r.effectiveFrom && r.effectiveFrom.getTime() > now.getTime()) return false;
      if (r.effectiveTo && r.effectiveTo.getTime() < now.getTime()) return false;
      return true;
    })
    .map((r) => ({
      id: r.id,
      sellerId: r.sellerId,
      categoryId: r.categoryId,
      rate: Number(r.rate),
      effectiveFrom: r.effectiveFrom,
      effectiveTo: r.effectiveTo,
    }));
}

export function commissionRateFor(
  rules: CommissionRuleLite[],
  sellerId: string,
  categoryId: string | null | undefined,
  sellerOverride?: number | null,
): number {
  const pick = (sellerScoped: boolean, categoryScoped: boolean) =>
    rules.find(
      (r) =>
        (sellerScoped ? r.sellerId === sellerId : r.sellerId === null) &&
        (categoryScoped ? r.categoryId === categoryId : r.categoryId === null),
    );
  if (categoryId) {
    const sellerCategory = pick(true, true);
    if (sellerCategory) return sellerCategory.rate;
    const globalCategory = pick(false, true);
    if (globalCategory) return globalCategory.rate;
  }
  const sellerDefault = pick(true, false);
  if (sellerDefault) return sellerDefault.rate;
  if (sellerOverride !== null && sellerOverride !== undefined) return sellerOverride;
  const globalDefault = pick(false, false);
  if (globalDefault) return globalDefault.rate;
  return DEFAULT_COMMISSION_RATE;
}

export async function addLedgerEntry(
  tx: Tx,
  input: {
    sellerId: string;
    sellerOrderId?: string | null;
    type: SellerLedgerType;
    amount: number;
    reference: string;
    currency?: string;
    note?: string | null;
    createdById?: string | null;
  },
) {
  const existing = await tx.sellerLedgerEntry.findUnique({
    where: { reference: input.reference },
  });
  if (existing) return existing;
  const aggregate = await tx.sellerLedgerEntry.aggregate({
    where: { sellerId: input.sellerId },
    _sum: { amount: true },
  });
  const previous = Number(aggregate._sum.amount ?? 0);
  const amount = roundMoney(input.amount);
  const balanceAfter = roundMoney(previous + amount);
  return tx.sellerLedgerEntry.create({
    data: {
      sellerId: input.sellerId,
      sellerOrderId: input.sellerOrderId ?? null,
      type: input.type,
      amount,
      balanceAfter,
      currency: input.currency ?? "UGX",
      reference: input.reference,
      note: input.note ?? null,
      createdById: input.createdById ?? null,
    },
  });
}

export async function sellerBalance(sellerId: string, tx?: Tx): Promise<number> {
  const client = tx ?? (await import("@/lib/prisma")).prisma;
  const aggregate = await client.sellerLedgerEntry.aggregate({
    where: { sellerId },
    _sum: { amount: true },
  });
  return roundMoney(Number(aggregate._sum.amount ?? 0));
}

export async function creditSellerOrderEarning(
  tx: Tx,
  sellerOrderId: string,
  actorId?: string | null,
) {
  const sellerOrder = await tx.sellerOrder.findUnique({ where: { id: sellerOrderId } });
  if (!sellerOrder || sellerOrder.status === "CANCELLED") return null;
  const earning = roundMoney(Number(sellerOrder.subtotal) - Number(sellerOrder.couponDiscount));
  const commission = roundMoney(Number(sellerOrder.commissionTotal));
  const currency = sellerOrder.currency;
  const base = { sellerId: sellerOrder.sellerId, sellerOrderId: sellerOrder.id, currency, createdById: actorId ?? null };
  if (earning > 0) {
    await addLedgerEntry(tx, {
      ...base,
      type: "SALE_EARNING",
      amount: earning,
      reference: `${sellerOrder.code}:EARNING`,
      note: `Sale earnings for ${sellerOrder.code}`,
    });
  }
  if (commission > 0) {
    await addLedgerEntry(tx, {
      ...base,
      type: "COMMISSION",
      amount: -commission,
      reference: `${sellerOrder.code}:COMMISSION`,
      note: `Platform commission for ${sellerOrder.code}`,
    });
  }
  return { earning, commission, net: roundMoney(earning - commission) };
}

export async function recordRefundAdjustmentsForOrder(
  tx: Tx,
  input: {
    orderId: string;
    refundReference: string;
    refundAmount: number;
    actorId?: string | null;
  },
) {
  if (input.refundAmount <= 0) return 0;
  const sellerOrders = await tx.sellerOrder.findMany({
    where: { orderId: input.orderId, status: { not: "CANCELLED" } },
    include: {
      ledgerEntries: {
        where: { type: "SALE_EARNING" },
        select: { id: true, amount: true },
      },
    },
  });
  const credited = sellerOrders.filter((so) => so.ledgerEntries.length > 0);
  const totalSellerGrand = credited.reduce((sum, so) => sum + Number(so.grandTotal), 0);
  if (credited.length === 0 || totalSellerGrand <= 0) return 0;
  const cappedRefund = Math.min(input.refundAmount, totalSellerGrand);
  const shares = allocateByWeight(
    cappedRefund,
    credited.map((so) => ({ key: so.id, weight: Number(so.grandTotal) })),
  );
  let adjustments = 0;
  for (const so of credited) {
    const share = roundMoney(Math.min(shares[so.id] ?? 0, Number(so.grandTotal)));
    if (share <= 0) continue;
    const reference = `${input.refundReference}:${so.id}`;
    const existing = await tx.sellerLedgerEntry.findUnique({ where: { reference } });
    if (existing) continue;
    await addLedgerEntry(tx, {
      sellerId: so.sellerId,
      sellerOrderId: so.id,
      type: "REFUND_ADJUSTMENT",
      amount: -share,
      currency: so.currency,
      reference,
      note: `Refund adjustment for ${so.code} (${input.refundReference})`,
      createdById: input.actorId ?? null,
    });
    adjustments += 1;
  }
  return adjustments;
}

export async function restoreOrderItemsStock(
  tx: Tx,
  items: Array<{ productId: string | null; variantId: string | null; quantity: number }>,
  options: { reference: string; reason: string; actorId?: string | null; movementType?: "RELEASE" | "RETURN" },
) {
  for (const item of items) {
    if (item.variantId) {
      const variant = await tx.productVariant.findUnique({ where: { id: item.variantId } });
      if (variant) {
        const before = variant.stockQuantity;
        const after = before + item.quantity;
        await tx.productVariant.update({ where: { id: variant.id }, data: { stockQuantity: after } });
        await tx.stockMovement.create({
          data: {
            variantId: variant.id,
            type: options.movementType ?? "RELEASE",
            quantityDelta: item.quantity,
            quantityBefore: before,
            quantityAfter: after,
            reason: options.reason,
            reference: options.reference,
            userId: options.actorId ?? null,
          },
        });
      }
    }
    if (item.productId) {
      await tx.product.updateMany({
        where: { id: item.productId, salesCount: { gte: item.quantity } },
        data: { salesCount: { decrement: item.quantity } },
      });
    }
  }
}

export async function syncMasterOrderStatus(
  tx: Tx,
  orderId: string,
  actorId?: string | null,
): Promise<OrderStatus | null> {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: {
      sellerOrders: { select: { id: true, status: true } },
      items: { select: { sellerId: true } },
    },
  });
  if (!order) return null;
  if (order.sellerOrders.length === 0) return null;
  if (["CANCELLED", "REFUNDED", "PARTIALLY_REFUNDED", "RETURN_REQUESTED", "RETURNED"].includes(order.status)) {
    return order.status;
  }
  const hasPlatformItems = order.items.some((i) => i.sellerId === null);
  const active = order.sellerOrders.filter((s) => s.status !== "CANCELLED");
  const currentRank = ORDER_RANK[order.status] ?? 0;
  const now = new Date();
  let target: OrderStatus | null = null;

  if (active.length === 0) {
    if (hasPlatformItems) return order.status;
    target = "CANCELLED";
  } else if (order.sellerOrders.every((s) => s.status === "DELIVERED" || s.status === "COMPLETED")) {
    target =
      order.sellerOrders.every((s) => s.status === "COMPLETED") && !hasPlatformItems
        ? "COMPLETED"
        : "DELIVERED";
  } else if (active.some((s) => ORDER_RANK[s.status] !== undefined)) {
    const ranks = active
      .filter((s) => s.status !== "DELIVERY_FAILED")
      .map((s) => ORDER_RANK[s.status])
      .filter((r): r is number => r !== undefined);
    if (ranks.length === 0 && active.every((s) => s.status === "DELIVERY_FAILED")) {
      target = "DELIVERY_FAILED";
    } else if (ranks.length > 0) {
      const minRank = Math.min(...ranks);
      target = RANK_STATUS[minRank] ?? null;
    }
  }
  if (!target) return order.status;
  if (target === order.status) return order.status;

  const targetRank = ORDER_RANK[target] ?? 0;
  const isFailure = target === "DELIVERY_FAILED";
  const isCancel = target === "CANCELLED";
  if (!isFailure && !isCancel && targetRank <= currentRank) {
    return order.status;
  }
  if (isFailure && order.status === "DELIVERY_FAILED") return order.status;

  const data: Prisma.OrderUpdateInput = { status: target };
  if (target === "DISPATCHED" && !order.dispatchedAt) data.dispatchedAt = now;
  if (target === "DELIVERED" && !order.deliveredAt) data.deliveredAt = now;
  if (target === "COMPLETED" && !order.completedAt) data.completedAt = now;
  if (target === "CANCELLED") {
    if (!order.cancelledAt) data.cancelledAt = now;
    if (!order.cancelReason) data.cancelReason = "All seller parcels cancelled";
  }
  await tx.order.update({ where: { id: order.id }, data });
  await tx.orderStatusHistory.create({
    data: {
      orderId: order.id,
      fromStatus: order.status,
      toStatus: target,
      note: "Updated from seller fulfilment",
      changedById: actorId ?? null,
    },
  });
  return target;
}
