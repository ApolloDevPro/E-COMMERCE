import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { roundMoney } from "@/lib/pricing";
import { SALE_STATUSES, orderStatusLabel, paymentMethodLabel } from "@/lib/orders";

const DAY_MS = 24 * 60 * 60 * 1000;

export const reportQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  format: z.enum(["json", "csv"]).optional().default("json"),
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function endOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      23,
      59,
      59,
      999,
    ),
  );
}

export function resolveReportRange(input: { from?: string; to?: string }): {
  from: Date;
  to: Date;
} {
  const now = new Date();
  let to = endOfUtcDay(now);
  if (input.to) {
    const parsed = new Date(input.to);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError("to is not a valid date", 422, "INVALID_DATE");
    }
    to = endOfUtcDay(parsed);
  }
  let from = startOfUtcDay(new Date(to.getTime() - 29 * DAY_MS));
  if (input.from) {
    const parsed = new Date(input.from);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError("from is not a valid date", 422, "INVALID_DATE");
    }
    from = startOfUtcDay(parsed);
  }
  if (from.getTime() > to.getTime()) {
    throw new AppError("from must be on or before to", 422, "INVALID_RANGE");
  }
  const spanDays = Math.ceil((to.getTime() - from.getTime()) / DAY_MS);
  if (spanDays > 366) {
    throw new AppError("Report range cannot exceed 366 days", 422, "RANGE_TOO_LARGE");
  }
  return { from, to };
}

export type ReportsData = Awaited<ReturnType<typeof buildReportsData>>;

export async function buildReportsData(query: { from?: string; to?: string }) {
  const range = resolveReportRange(query);
  const saleStatuses = SALE_STATUSES as OrderStatus[];

  const [
    orders,
    statusGroups,
    categories,
    paymentGroups,
    refundGroups,
    returnGroups,
    newRegisteredUsers,
    variants,
    lowStockVariants,
  ] = await Promise.all([
    prisma.order.findMany({
      where: { placedAt: { gte: range.from, lte: range.to } },
      select: {
        id: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        currency: true,
        subtotal: true,
        couponDiscount: true,
        taxTotal: true,
        deliveryFee: true,
        grandTotal: true,
        amountPaid: true,
        refundedTotal: true,
        email: true,
        userId: true,
        isGuest: true,
        placedAt: true,
        items: {
          select: {
            productName: true,
            variantTitle: true,
            sku: true,
            quantity: true,
            lineTotal: true,
            productSnapshot: true,
          },
        },
      },
      orderBy: { placedAt: "asc" },
    }),
    prisma.order.groupBy({
      by: ["status"],
      where: { placedAt: { gte: range.from, lte: range.to } },
      _count: { _all: true },
      _sum: { grandTotal: true },
    }),
    prisma.category.findMany({ select: { id: true, name: true } }),
    prisma.payment.groupBy({
      by: ["method", "status"],
      where: { createdAt: { gte: range.from, lte: range.to } },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.refund.groupBy({
      by: ["status"],
      where: { createdAt: { gte: range.from, lte: range.to } },
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.returnRequest.groupBy({
      by: ["status"],
      where: { createdAt: { gte: range.from, lte: range.to } },
      _count: { _all: true },
    }),
    prisma.user.count({
      where: { createdAt: { gte: range.from, lte: range.to } },
    }),
    prisma.productVariant.findMany({
      select: { stockQuantity: true, lowStockThreshold: true, costPrice: true, isActive: true },
    }),
    prisma.productVariant.findMany({
      where: { isActive: true },
      orderBy: { stockQuantity: "asc" },
      take: 25,
      include: {
        product: { select: { id: true, name: true, slug: true, status: true } },
      },
    }),
  ]);

  const saleOrders = orders.filter((o) => saleStatuses.includes(o.status));
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  let grossSales = 0;
  let discounts = 0;
  let tax = 0;
  let deliveryFees = 0;
  let totalRevenue = 0;
  let refunds = 0;
  let cancelledOrders = 0;
  let cancelledValue = 0;
  const productMap = new Map<string, { productName: string; sku: string; quantity: number; revenue: number }>();
  const categoryMap = new Map<string, { name: string; quantity: number; revenue: number }>();
  const dailyMap = new Map<
    string,
    { date: string; orders: number; grossSales: number; discounts: number; tax: number; deliveryFees: number; totalRevenue: number; refunds: number }
  >();

  const emailCounts = new Map<string, number>();
  let guestOrders = 0;
  let registeredOrders = 0;

  for (const order of orders) {
    if (order.status === "CANCELLED") {
      cancelledOrders += 1;
      cancelledValue += Number(order.grandTotal);
    }
    if (!saleStatuses.includes(order.status)) continue;
    grossSales += Number(order.subtotal);
    discounts += Number(order.couponDiscount);
    tax += Number(order.taxTotal);
    deliveryFees += Number(order.deliveryFee);
    totalRevenue += Number(order.grandTotal);
    refunds += Number(order.refundedTotal);
    if (order.isGuest) guestOrders += 1;
    else registeredOrders += 1;
    const email = order.email.toLowerCase();
    emailCounts.set(email, (emailCounts.get(email) ?? 0) + 1);

    const dayKey = order.placedAt.toISOString().slice(0, 10);
    const day = dailyMap.get(dayKey) ?? {
      date: dayKey,
      orders: 0,
      grossSales: 0,
      discounts: 0,
      tax: 0,
      deliveryFees: 0,
      totalRevenue: 0,
      refunds: 0,
    };
    day.orders += 1;
    day.grossSales += Number(order.subtotal);
    day.discounts += Number(order.couponDiscount);
    day.tax += Number(order.taxTotal);
    day.deliveryFees += Number(order.deliveryFee);
    day.totalRevenue += Number(order.grandTotal);
    day.refunds += Number(order.refundedTotal);
    dailyMap.set(dayKey, day);

    for (const item of order.items) {
      const key = `${item.sku}`;
      const entry = productMap.get(key) ?? {
        productName: item.productName,
        sku: item.sku,
        quantity: 0,
        revenue: 0,
      };
      entry.quantity += item.quantity;
      entry.revenue += Number(item.lineTotal);
      productMap.set(key, entry);

      const snapshot = (item.productSnapshot ?? {}) as { categoryId?: string | null };
      const catId = snapshot.categoryId ?? "uncategorised";
      const cat = categoryMap.get(catId) ?? {
        name: catId === "uncategorised" ? "Uncategorised" : (categoryName.get(catId) ?? "Uncategorised"),
        quantity: 0,
        revenue: 0,
      };
      cat.quantity += item.quantity;
      cat.revenue += Number(item.lineTotal);
      categoryMap.set(catId, cat);
    }
  }

  const daily: Array<{
    date: string;
    orders: number;
    grossSales: number;
    discounts: number;
    tax: number;
    deliveryFees: number;
    totalRevenue: number;
    refunds: number;
    netRevenue: number;
  }> = [];
  for (let t = range.from.getTime(); t <= range.to.getTime(); t += DAY_MS) {
    const key = new Date(t).toISOString().slice(0, 10);
    const day = dailyMap.get(key);
    daily.push({
      date: key,
      orders: day?.orders ?? 0,
      grossSales: roundMoney(day?.grossSales ?? 0),
      discounts: roundMoney(day?.discounts ?? 0),
      tax: roundMoney(day?.tax ?? 0),
      deliveryFees: roundMoney(day?.deliveryFees ?? 0),
      totalRevenue: roundMoney(day?.totalRevenue ?? 0),
      refunds: roundMoney(day?.refunds ?? 0),
      netRevenue: roundMoney((day?.totalRevenue ?? 0) - (day?.refunds ?? 0)),
    });
  }

  const netRevenue = roundMoney(totalRevenue - refunds);
  const salesCount = saleOrders.length;

  const paymentOrderMap = new Map<
    string,
    { method: string; label: string; orders: number; revenue: number; paid: number }
  >();
  for (const order of saleOrders) {
    const entry = paymentOrderMap.get(order.paymentMethod) ?? {
      method: order.paymentMethod,
      label: paymentMethodLabel(order.paymentMethod),
      orders: 0,
      revenue: 0,
      paid: 0,
    };
    entry.orders += 1;
    entry.revenue += Number(order.grandTotal);
    entry.paid += Number(order.amountPaid);
    paymentOrderMap.set(order.paymentMethod, entry);
  }

  const inventoryValuation = roundMoney(
    variants
      .filter((v) => v.isActive)
      .reduce((sum, v) => sum + v.stockQuantity * Number(v.costPrice ?? 0), 0),
  );
  const lowStockCount = variants.filter(
    (v) => v.isActive && v.stockQuantity > 0 && v.stockQuantity <= v.lowStockThreshold,
  ).length;
  const outOfStockCount = variants.filter((v) => v.isActive && v.stockQuantity <= 0).length;

  let uniqueCustomers = 0;
  let repeatCustomers = 0;
  for (const count of emailCounts.values()) {
    uniqueCustomers += 1;
    if (count > 1) repeatCustomers += 1;
  }

  const statusCounts: Record<string, number> = {};
  for (const row of statusGroups) statusCounts[row.status] = row._count._all;

  return {
    range: {
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      fromDate: range.from.toISOString().slice(0, 10),
      toDate: range.to.toISOString().slice(0, 10),
    },
    summary: {
      totalOrders: orders.length,
      salesOrders: salesCount,
      cancelledOrders,
      cancelledValue: roundMoney(cancelledValue),
      grossSales: roundMoney(grossSales),
      discounts: roundMoney(discounts),
      tax: roundMoney(tax),
      deliveryFees: roundMoney(deliveryFees),
      totalRevenue: roundMoney(totalRevenue),
      refunds: roundMoney(refunds),
      netRevenue,
      averageOrderValue: salesCount > 0 ? roundMoney(netRevenue / salesCount) : 0,
    },
    ordersByStatus: Object.entries(statusCounts)
      .map(([status, count]) => ({
        status,
        label: orderStatusLabel(status),
        count,
        value: roundMoney(
          statusGroups.find((g) => g.status === status)?._sum.grandTotal
            ? Number(statusGroups.find((g) => g.status === status)!._sum.grandTotal)
            : 0,
        ),
      }))
      .sort((a, b) => b.count - a.count),
    daily,
    topProducts: Array.from(productMap.values())
      .map((p) => ({ ...p, revenue: roundMoney(p.revenue) }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10),
    categorySales: Array.from(categoryMap.values())
      .map((c) => ({ ...c, revenue: roundMoney(c.revenue) }))
      .sort((a, b) => b.revenue - a.revenue),
    paymentSummary: Array.from(paymentOrderMap.values()).map((p) => ({
      method: p.method,
      label: p.label,
      orders: p.orders,
      revenue: roundMoney(p.revenue),
      paid: roundMoney(p.paid),
      outstanding: roundMoney(Math.max(0, p.revenue - p.paid)),
    })),
    paymentTransactions: paymentGroups.map((g) => ({
      method: g.method,
      label: paymentMethodLabel(g.method),
      status: g.status,
      count: g._count._all,
      amount: roundMoney(Number(g._sum.amount ?? 0)),
    })),
    refundSummary: refundGroups.map((g) => ({
      status: g.status,
      count: g._count._all,
      amount: roundMoney(Number(g._sum.amount ?? 0)),
    })),
    returnSummary: returnGroups.map((g) => ({
      status: g.status,
      count: g._count._all,
    })),
    customerSummary: {
      uniqueCustomers,
      repeatCustomers,
      newRegisteredUsers,
      guestOrders,
      registeredOrders,
    },
    inventory: {
      valuation: inventoryValuation,
      lowStockCount,
      outOfStockCount,
      lowStockItems: lowStockVariants
        .filter((v) => v.stockQuantity <= v.lowStockThreshold)
        .slice(0, 10)
        .map((v) => ({
          id: v.id,
          sku: v.sku,
          title: v.title,
          stockQuantity: v.stockQuantity,
          lowStockThreshold: v.lowStockThreshold,
          productName: v.product.name,
          productSlug: v.product.slug,
          productStatus: v.product.status,
        })),
    },
  };
}

function csvEscape(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function reportsToCsv(data: ReportsData): string {
  const lines: string[] = [];
  lines.push(`ShopKart report,${data.range.fromDate},${data.range.toDate}`);
  lines.push("");
  lines.push("Metric,Value");
  for (const [key, value] of Object.entries(data.summary)) {
    lines.push(`${csvEscape(key)},${csvEscape(value)}`);
  }
  lines.push("");
  lines.push(
    "Date,Orders,Gross sales,Discounts,Tax,Delivery fees,Total revenue,Refunds,Net revenue",
  );
  for (const d of data.daily) {
    lines.push(
      [
        d.date,
        d.orders,
        d.grossSales,
        d.discounts,
        d.tax,
        d.deliveryFees,
        d.totalRevenue,
        d.refunds,
        d.netRevenue,
      ].join(","),
    );
  }
  lines.push("");
  lines.push("Product,SKU,Quantity,Revenue");
  for (const p of data.topProducts) {
    lines.push([p.productName, p.sku, p.quantity, p.revenue].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Category,Quantity,Revenue");
  for (const c of data.categorySales) {
    lines.push([c.name, c.quantity, c.revenue].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Payment method,Orders,Revenue,Paid,Outstanding");
  for (const p of data.paymentSummary) {
    lines.push([p.label, p.orders, p.revenue, p.paid, p.outstanding].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Order status,Count,Value");
  for (const s of data.ordersByStatus) {
    lines.push([s.label, s.count, s.value].map(csvEscape).join(","));
  }
  return lines.join("\r\n");
}
