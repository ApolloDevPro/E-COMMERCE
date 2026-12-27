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
  period: z.enum(["daily", "weekly", "monthly", "annual"]).optional().default("daily"),
  format: z.enum(["json", "csv", "xls"]).optional().default("json"),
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
  if (spanDays > 3660) {
    throw new AppError("Report range cannot exceed 10 years", 422, "RANGE_TOO_LARGE");
  }
  return { from, to };
}

export type ReportsData = Awaited<ReturnType<typeof buildReportsData>>;

export async function buildReportsData(query: { from?: string; to?: string; period?: z.infer<typeof reportQuerySchema>["period"] }) {
  const range = resolveReportRange(query);
  const saleStatuses = SALE_STATUSES as OrderStatus[];
  const rangeMs = range.to.getTime() - range.from.getTime();
  const previousTo = new Date(range.from.getTime() - 1);
  const previousFrom = startOfUtcDay(new Date(previousTo.getTime() - rangeMs));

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
    brands,
    deadStockCount,
    slowMovers,
    previousOrders,
    previousTotalOrders,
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
        customerName: true,
        userId: true,
        isGuest: true,
        placedAt: true,
        cancelReason: true,
        couponCode: true,
        deliveryMethodName: true,
        deliveryZoneId: true,
        deliveryZone: { select: { name: true } },
        riderId: true,
        rider: { select: { fullName: true } },
        dispatchedAt: true,
        deliveredAt: true,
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
      select: {
        sku: true,
        stockQuantity: true,
        lowStockThreshold: true,
        costPrice: true,
        isActive: true,
      },
    }),
    prisma.productVariant.findMany({
      where: { isActive: true },
      orderBy: { stockQuantity: "asc" },
      take: 25,
      include: {
        product: { select: { id: true, name: true, slug: true, status: true } },
      },
    }),
    prisma.brand.findMany({ select: { id: true, name: true } }),
    prisma.product.count({ where: { status: "ACTIVE", salesCount: 0 } }),
    prisma.product.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ salesCount: "asc" }, { viewCount: "desc" }],
      take: 6,
      select: { id: true, name: true, sku: true, slug: true, salesCount: true, viewCount: true },
    }),
    prisma.order.findMany({
      where: {
        placedAt: { gte: previousFrom, lte: previousTo },
        status: { in: saleStatuses },
      },
      select: { grandTotal: true, refundedTotal: true },
    }),
    prisma.order.count({
      where: { placedAt: { gte: previousFrom, lte: previousTo } },
    }),
  ]);

  const round1 = (value: number) => Math.round(value * 10) / 10;
  const saleOrders = orders.filter((o) => saleStatuses.includes(o.status));
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const brandName = new Map(brands.map((b) => [b.id, b.name]));
  const costBySku = new Map(
    variants
      .filter((v) => v.costPrice !== null && v.costPrice !== undefined)
      .map((v) => [v.sku, Number(v.costPrice)]),
  );

  let grossSales = 0;
  let discounts = 0;
  let tax = 0;
  let deliveryFees = 0;
  let totalRevenue = 0;
  let refunds = 0;
  let cancelledOrders = 0;
  let cancelledValue = 0;
  let totalCogs = 0;
  let failedDeliveries = 0;
  let deliveryHoursSum = 0;
  let deliveryHoursCount = 0;
  const productMap = new Map<
    string,
    { productName: string; sku: string; quantity: number; revenue: number; cost: number }
  >();
  const categoryMap = new Map<string, { categoryName: string; quantity: number; revenue: number }>();
  const brandMap = new Map<string, { brandName: string; quantity: number; revenue: number }>();
  const customerMap = new Map<
    string,
    { name: string; email: string; orders: number; revenue: number; lastOrderAt: string }
  >();
  const couponMap = new Map<string, { code: string; orders: number; discount: number }>();
  const cancellationMap = new Map<string, { reason: string; count: number; value: number }>();
  const deliveryMethodMap = new Map<string, { method: string; orders: number; revenue: number }>();
  const zoneMap = new Map<string, { zone: string; orders: number; revenue: number }>();
  const riderMap = new Map<string, { rider: string; orders: number; revenue: number }>();
  const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekdaySales = WEEKDAYS.map((day) => ({ day, orders: 0, revenue: 0 }));
  const hourlySales = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0, revenue: 0 }));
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
      const value = Number(order.grandTotal);
      cancelledValue += value;
      const reason = order.cancelReason?.trim() || "Not specified";
      const entry = cancellationMap.get(reason) ?? { reason, count: 0, value: 0 };
      entry.count += 1;
      entry.value += value;
      cancellationMap.set(reason, entry);
    }
    if (!saleStatuses.includes(order.status)) continue;
    if (order.status === "DELIVERY_FAILED") failedDeliveries += 1;
    if (order.dispatchedAt && order.deliveredAt) {
      const hours = (order.deliveredAt.getTime() - order.dispatchedAt.getTime()) / 3600000;
      if (hours >= 0) {
        deliveryHoursSum += hours;
        deliveryHoursCount += 1;
      }
    }
    const orderTotal = Number(order.grandTotal);
    grossSales += Number(order.subtotal);
    discounts += Number(order.couponDiscount);
    tax += Number(order.taxTotal);
    deliveryFees += Number(order.deliveryFee);
    totalRevenue += orderTotal;
    refunds += Number(order.refundedTotal);
    if (order.isGuest) guestOrders += 1;
    else registeredOrders += 1;
    const email = order.email.toLowerCase();
    emailCounts.set(email, (emailCounts.get(email) ?? 0) + 1);
    const customer = customerMap.get(email) ?? {
      name: order.customerName,
      email,
      orders: 0,
      revenue: 0,
      lastOrderAt: order.placedAt.toISOString(),
    };
    customer.orders += 1;
    customer.revenue += orderTotal;
    if (order.placedAt.toISOString() > customer.lastOrderAt) {
      customer.lastOrderAt = order.placedAt.toISOString();
    }
    customerMap.set(email, customer);

    if (order.couponCode) {
      const coupon = couponMap.get(order.couponCode) ?? {
        code: order.couponCode,
        orders: 0,
        discount: 0,
      };
      coupon.orders += 1;
      coupon.discount += Number(order.couponDiscount);
      couponMap.set(order.couponCode, coupon);
    }

    const methodLabel = order.deliveryMethodName ?? "Unspecified";
    const method = deliveryMethodMap.get(methodLabel) ?? {
      method: methodLabel,
      orders: 0,
      revenue: 0,
    };
    method.orders += 1;
    method.revenue += orderTotal;
    deliveryMethodMap.set(methodLabel, method);

    const zoneLabel = order.deliveryZone?.name ?? "Unassigned";
    const zone = zoneMap.get(zoneLabel) ?? { zone: zoneLabel, orders: 0, revenue: 0 };
    zone.orders += 1;
    zone.revenue += orderTotal;
    zoneMap.set(zoneLabel, zone);

    const riderLabel = order.rider?.fullName ?? "Unassigned";
    const rider = riderMap.get(riderLabel) ?? { rider: riderLabel, orders: 0, revenue: 0 };
    rider.orders += 1;
    rider.revenue += orderTotal;
    riderMap.set(riderLabel, rider);

    const weekday = weekdaySales[order.placedAt.getUTCDay()];
    if (weekday) {
      weekday.orders += 1;
      weekday.revenue += orderTotal;
    }
    const hourBucket = hourlySales[order.placedAt.getUTCHours()];
    if (hourBucket) {
      hourBucket.orders += 1;
      hourBucket.revenue += orderTotal;
    }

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
    day.totalRevenue += orderTotal;
    day.refunds += Number(order.refundedTotal);
    dailyMap.set(dayKey, day);

    for (const item of order.items) {
      const key = `${item.sku}`;
      const lineTotal = Number(item.lineTotal);
      const lineCost = (costBySku.get(item.sku) ?? 0) * item.quantity;
      totalCogs += lineCost;
      const entry = productMap.get(key) ?? {
        productName: item.productName,
        sku: item.sku,
        quantity: 0,
        revenue: 0,
        cost: 0,
      };
      entry.quantity += item.quantity;
      entry.revenue += lineTotal;
      entry.cost += lineCost;
      productMap.set(key, entry);

      const snapshot = (item.productSnapshot ?? {}) as {
        categoryId?: string | null;
        brandId?: string | null;
      };
      const catId = snapshot.categoryId ?? "uncategorised";
      const cat = categoryMap.get(catId) ?? {
        categoryName:
          catId === "uncategorised" ? "Uncategorised" : (categoryName.get(catId) ?? "Uncategorised"),
        quantity: 0,
        revenue: 0,
      };
      cat.quantity += item.quantity;
      cat.revenue += lineTotal;
      categoryMap.set(catId, cat);

      const brandId = snapshot.brandId ?? "unbranded";
      const brand = brandMap.get(brandId) ?? {
        brandName:
          brandId === "unbranded" ? "Unbranded" : (brandName.get(brandId) ?? "Unbranded"),
        quantity: 0,
        revenue: 0,
      };
      brand.quantity += item.quantity;
      brand.revenue += lineTotal;
      brandMap.set(brandId, brand);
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

  const period = query.period ?? "daily";
  const series = groupReportSeries(daily, period);

  const netRevenue = roundMoney(totalRevenue - refunds);
  const salesCount = saleOrders.length;
  const returnsCount = returnGroups.reduce((sum, g) => sum + g._count._all, 0);
  const refundCount = refundGroups.reduce((sum, g) => sum + g._count._all, 0);
  const cogs = roundMoney(totalCogs);
  const grossProfit = roundMoney(netRevenue - cogs);
  const marginPercent = netRevenue > 0 ? round1((grossProfit / netRevenue) * 100) : 0;

  let previousRevenue = 0;
  let previousRefunds = 0;
  for (const order of previousOrders) {
    previousRevenue += Number(order.grandTotal);
    previousRefunds += Number(order.refundedTotal);
  }
  const previousNetRevenue = roundMoney(previousRevenue - previousRefunds);
  const previousAverageOrderValue =
    previousOrders.length > 0 ? roundMoney(previousNetRevenue / previousOrders.length) : 0;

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
    period,
    series,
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
      cogs,
      grossProfit,
      marginPercent,
      returnsCount,
      refundCount,
      cancellationRate: orders.length > 0 ? round1((cancelledOrders / orders.length) * 100) : 0,
      refundRate: salesCount > 0 ? round1((refundCount / salesCount) * 100) : 0,
      returnRate: salesCount > 0 ? round1((returnsCount / salesCount) * 100) : 0,
    },
    comparison: {
      fromDate: previousFrom.toISOString().slice(0, 10),
      toDate: previousTo.toISOString().slice(0, 10),
      totalOrders: previousTotalOrders,
      salesOrders: previousOrders.length,
      grossSales: roundMoney(previousRevenue),
      netRevenue: previousNetRevenue,
      refunds: roundMoney(previousRefunds),
      averageOrderValue: previousAverageOrderValue,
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
      .map((p) => ({
        productName: p.productName,
        sku: p.sku,
        quantity: p.quantity,
        revenue: roundMoney(p.revenue),
        cost: roundMoney(p.cost),
        profit: roundMoney(p.revenue - p.cost),
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10),
    categorySales: Array.from(categoryMap.values())
      .map((c) => ({ ...c, revenue: roundMoney(c.revenue) }))
      .sort((a, b) => b.revenue - a.revenue),
    brandSales: Array.from(brandMap.values())
      .map((b) => ({ ...b, revenue: roundMoney(b.revenue) }))
      .sort((a, b) => b.revenue - a.revenue),
    topCustomers: Array.from(customerMap.values())
      .map((c) => ({ ...c, revenue: roundMoney(c.revenue) }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10),
    couponUsage: Array.from(couponMap.values())
      .map((c) => ({ ...c, discount: roundMoney(c.discount) }))
      .sort((a, b) => b.discount - a.discount)
      .slice(0, 10),
    cancellationReasons: Array.from(cancellationMap.values())
      .map((c) => ({ ...c, value: roundMoney(c.value) }))
      .sort((a, b) => b.count - a.count),
    delivery: {
      averageDeliveryHours:
        deliveryHoursCount > 0 ? round1(deliveryHoursSum / deliveryHoursCount) : null,
      deliveredShipments: deliveryHoursCount,
      failedDeliveries,
      byMethod: Array.from(deliveryMethodMap.values())
        .map((m) => ({ ...m, revenue: roundMoney(m.revenue) }))
        .sort((a, b) => b.orders - a.orders),
      byZone: Array.from(zoneMap.values())
        .map((z) => ({ ...z, revenue: roundMoney(z.revenue) }))
        .sort((a, b) => b.orders - a.orders),
      byRider: Array.from(riderMap.values())
        .map((r) => ({ ...r, revenue: roundMoney(r.revenue) }))
        .sort((a, b) => b.orders - a.orders),
    },
    weekdaySales: weekdaySales.map((d) => ({ ...d, revenue: roundMoney(d.revenue) })),
    hourlySales: hourlySales.map((h) => ({ ...h, revenue: roundMoney(h.revenue) })),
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
      deadStockCount,
      slowMovers: slowMovers.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        slug: p.slug,
        salesCount: p.salesCount,
        viewCount: p.viewCount,
      })),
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
  lines.push("Product,SKU,Quantity,Revenue,Cost,Gross profit");
  for (const p of data.topProducts) {
    lines.push(
      [p.productName, p.sku, p.quantity, p.revenue, p.cost, p.profit].map(csvEscape).join(","),
    );
  }
  lines.push("");
  lines.push("Category,Quantity,Revenue");
  for (const c of data.categorySales) {
    lines.push([c.categoryName, c.quantity, c.revenue].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Brand,Quantity,Revenue");
  for (const b of data.brandSales) {
    lines.push([b.brandName, b.quantity, b.revenue].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Payment method,Orders,Revenue,Paid,Outstanding");
  for (const p of data.paymentSummary) {
    lines.push([p.label, p.orders, p.revenue, p.paid, p.outstanding].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Payment method,Status,Count,Amount");
  for (const t of data.paymentTransactions) {
    lines.push([t.label, t.status, t.count, t.amount].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Order status,Count,Value");
  for (const s of data.ordersByStatus) {
    lines.push([s.label, s.count, s.value].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Refund status,Count,Amount");
  for (const r of data.refundSummary) {
    lines.push([r.status, r.count, r.amount].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Return status,Count");
  for (const r of data.returnSummary) {
    lines.push([r.status, r.count].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Coupon code,Orders,Discount");
  for (const c of data.couponUsage) {
    lines.push([c.code, c.orders, c.discount].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Customer,Email,Orders,Revenue,Last order");
  for (const c of data.topCustomers) {
    lines.push([c.name, c.email, c.orders, c.revenue, c.lastOrderAt].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Cancellation reason,Count,Value");
  for (const c of data.cancellationReasons) {
    lines.push([c.reason, c.count, c.value].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Delivery method,Orders,Revenue");
  for (const d of data.delivery.byMethod) {
    lines.push([d.method, d.orders, d.revenue].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Delivery zone,Orders,Revenue");
  for (const z of data.delivery.byZone) {
    lines.push([z.zone, z.orders, z.revenue].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Rider,Orders,Revenue");
  for (const r of data.delivery.byRider) {
    lines.push([r.rider, r.orders, r.revenue].map(csvEscape).join(","));
  }
  lines.push("");
  lines.push("Slow mover,SKU,Sales,Views");
  for (const s of data.inventory.slowMovers) {
    lines.push([s.name, s.sku, s.salesCount, s.viewCount].map(csvEscape).join(","));
  }
  return lines.join("\r\n");
}


type DailyReportRow = {
  date: string;
  orders: number;
  grossSales: number;
  discounts: number;
  tax: number;
  deliveryFees: number;
  totalRevenue: number;
  refunds: number;
  netRevenue: number;
};

export type ReportSeriesRow = Omit<DailyReportRow, "date"> & {
  key: string;
  label: string;
  from: string;
  to: string;
};

function startOfIsoWeek(date: Date): Date {
  const d = startOfUtcDay(date);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  return new Date(d.getTime() + diff * DAY_MS);
}

function groupReportSeries(
  daily: DailyReportRow[],
  period: "daily" | "weekly" | "monthly" | "annual",
): ReportSeriesRow[] {
  const buckets = new Map<string, ReportSeriesRow>();
  for (const row of daily) {
    const date = new Date(`${row.date}T00:00:00.000Z`);
    let key = row.date;
    let label = row.date;
    let from = row.date;
    let to = row.date;
    if (period === "weekly") {
      const monday = startOfIsoWeek(date);
      const sunday = new Date(monday.getTime() + 6 * DAY_MS);
      key = monday.toISOString().slice(0, 10);
      from = key;
      to = sunday.toISOString().slice(0, 10);
      label = `Week of ${key}`;
    } else if (period === "monthly") {
      key = row.date.slice(0, 7);
      label = date.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
      from = `${key}-01`;
      const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
      to = last.toISOString().slice(0, 10);
    } else if (period === "annual") {
      key = row.date.slice(0, 4);
      label = key;
      from = `${key}-01-01`;
      to = `${key}-12-31`;
    }
    const bucket =
      buckets.get(key) ??
      ({ key, label, from, to, orders: 0, grossSales: 0, discounts: 0, tax: 0, deliveryFees: 0, totalRevenue: 0, refunds: 0, netRevenue: 0 } satisfies ReportSeriesRow);
    bucket.orders += row.orders;
    bucket.grossSales += row.grossSales;
    bucket.discounts += row.discounts;
    bucket.tax += row.tax;
    bucket.deliveryFees += row.deliveryFees;
    bucket.totalRevenue += row.totalRevenue;
    bucket.refunds += row.refunds;
    bucket.netRevenue += row.netRevenue;
    buckets.set(key, bucket);
  }
  return Array.from(buckets.values()).map((row) => ({
    ...row,
    grossSales: roundMoney(row.grossSales),
    discounts: roundMoney(row.discounts),
    tax: roundMoney(row.tax),
    deliveryFees: roundMoney(row.deliveryFees),
    totalRevenue: roundMoney(row.totalRevenue),
    refunds: roundMoney(row.refunds),
    netRevenue: roundMoney(row.netRevenue),
  }));
}

function htmlEscape(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function reportsToXlsHtml(data: ReportsData): string {
  const table = (title: string, headers: string[], rows: Array<Array<unknown>>) => `
    <h3>${htmlEscape(title)}</h3>
    <table border="1"><thead><tr>${headers.map((h) => `<th>${htmlEscape(h)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${htmlEscape(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>ShopKart report ${htmlEscape(data.range.fromDate)} to ${htmlEscape(data.range.toDate)}</title></head><body>
  <h1>${htmlEscape("ShopKart")} report (${htmlEscape(data.period)})</h1>
  <p>${htmlEscape(data.range.fromDate)} to ${htmlEscape(data.range.toDate)}</p>
  ${table("Summary", ["Metric", "Value"], Object.entries(data.summary))}
  ${table(`Sales by ${data.period}`, ["Period", "Orders", "Gross sales", "Discounts", "Tax", "Delivery fees", "Total revenue", "Refunds", "Net revenue"], data.series.map((s) => [s.label, s.orders, s.grossSales, s.discounts, s.tax, s.deliveryFees, s.totalRevenue, s.refunds, s.netRevenue]))}
  ${table("Top products", ["Product", "SKU", "Quantity", "Revenue", "Cost", "Gross profit"], data.topProducts.map((p) => [p.productName, p.sku, p.quantity, p.revenue, p.cost, p.profit]))}
  ${table("Category sales", ["Category", "Quantity", "Revenue"], data.categorySales.map((c) => [c.categoryName, c.quantity, c.revenue]))}
  ${table("Brand sales", ["Brand", "Quantity", "Revenue"], data.brandSales.map((b) => [b.brandName, b.quantity, b.revenue]))}
  ${table("Payment summary", ["Method", "Orders", "Revenue", "Paid", "Outstanding"], data.paymentSummary.map((p) => [p.label, p.orders, p.revenue, p.paid, p.outstanding]))}
  ${table("Orders by status", ["Status", "Count", "Value"], data.ordersByStatus.map((s) => [s.label, s.count, s.value]))}
  ${table("Refunds", ["Status", "Count", "Amount"], data.refundSummary.map((r) => [r.status, r.count, r.amount]))}
  ${table("Returns", ["Status", "Count"], data.returnSummary.map((r) => [r.status, r.count]))}
  ${table("Coupons", ["Code", "Orders", "Discount"], data.couponUsage.map((c) => [c.code, c.orders, c.discount]))}
  </body></html>`;
}
