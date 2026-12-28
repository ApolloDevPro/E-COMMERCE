import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { Prisma, type DeliveryStatus, type OrderStatus, type PaymentMethod } from "@prisma/client";
import { config } from "@/lib/config";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { invalidateCatalogCache } from "@/lib/cache";
import { roundMoney, calculateTotals } from "@/lib/pricing";
import {
  computeDeliveryFee,
  deliveryStatusLabel,
  deliveryWindow,
  matchZone,
} from "@/lib/delivery";
import {
  ORDER_STATUSES,
  ORDER_TRANSITIONS,
  canTransition,
  isCustomerCancellable,
  isStaffCancellable,
  orderStatusAfterRefund,
  orderStatusLabel,
  paymentMethodLabel,
} from "@/lib/orders";
import { addItem, getCartView, validateCoupon, type CartOwner } from "@/lib/services/cart";
import { getSettings } from "@/lib/services/settings";
import { notify, notifyAdmins } from "@/lib/services/notifications";
import { createRefund, newReference } from "@/lib/services/refunds";
import {
  markCodCollected,
  providerFor,
  toPaymentView,
  type PaymentView,
} from "@/lib/services/payments";
import { devOtpPayload, issueOtp, verifyOtp } from "@/lib/services/otp";
import {
  allocateByWeight,
  commissionRateFor,
  creditSellerOrderEarning,
  loadCommissionRules,
  restoreOrderItemsStock,
  syncMasterOrderStatus,
} from "@/lib/services/seller-finance";

const DAY_MS = 24 * 60 * 60 * 1000;
const GUEST_TOKEN_TTL_MS = 30 * DAY_MS;
const WORKFLOW_MANAGED: OrderStatus[] = [
  "RETURN_REQUESTED",
  "REFUNDED",
  "PARTIALLY_REFUNDED",
];

function guestSecret(): string {
  return (
    process.env.GUEST_ACCESS_SECRET ??
    `${process.env.SESSION_COOKIE_NAME ?? "shopkart"}-guest-access-dev-secret`
  );
}

export function signGuestOrderToken(orderNumber: string, email: string): string {
  const payload = `${orderNumber}:${email.toLowerCase()}:${Date.now()}`;
  const signature = createHmac("sha256", guestSecret()).update(payload).digest("hex");
  return Buffer.from(`${payload}:${signature}`).toString("base64url");
}

export function verifyGuestOrderToken(token: string, orderNumber: string): string | null {
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parts = decoded.split(":");
    if (parts.length !== 4) return null;
    const [number, email, issuedAt, signature] = parts;
    if (number !== orderNumber) return null;
    const expected = createHmac("sha256", guestSecret())
      .update(`${number}:${email}:${issuedAt}`)
      .digest("hex");
    const a = Buffer.from(signature, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const issued = Number(issuedAt);
    if (!Number.isFinite(issued) || Date.now() - issued > GUEST_TOKEN_TTL_MS) return null;
    return email.toLowerCase();
  } catch {
    return null;
  }
}

function orderNumberFor(now: Date): string {
  const y = String(now.getUTCFullYear()).slice(2);
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `SK-${y}${m}${d}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

const shipmentSummaryInclude = {
  events: { orderBy: { createdAt: "desc" } },
  rider: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      vehicleType: true,
      vehiclePlate: true,
    },
  },
} satisfies Prisma.ShipmentInclude;

const orderInclude = {
  items: { orderBy: { createdAt: "asc" } },
  payments: { orderBy: { createdAt: "desc" } },
  statusHistory: { orderBy: { createdAt: "asc" } },
  shipments: {
    orderBy: { createdAt: "asc" },
    include: shipmentSummaryInclude,
  },
  sellerOrders: {
    orderBy: { createdAt: "asc" },
    include: {
      seller: { select: { id: true, businessName: true, slug: true, status: true } },
      handoverLogs: { orderBy: { createdAt: "desc" } },
    },
  },
  deliveryMethod: { select: { id: true, name: true, code: true } },
  deliveryZone: { select: { id: true, name: true } },
  returnRequests: {
    orderBy: { createdAt: "desc" },
    include: { items: true },
  },
  refunds: { orderBy: { createdAt: "desc" } },
} satisfies Prisma.OrderInclude;

export type OrderWithRelations = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export type OrderView = ReturnType<typeof toOrderView>;

type OrderShipment = OrderWithRelations["shipments"][number];

function toShipmentSummary(shipment: OrderShipment) {
  return {
    id: shipment.id,
    sellerOrderId: shipment.sellerOrderId,
    trackingNumber: shipment.trackingNumber,
    status: shipment.status,
    statusLabel: deliveryStatusLabel(shipment.status),
    methodName: shipment.methodName,
    zoneName: shipment.zoneName,
    recipientName: shipment.recipientName,
    destination: shipment.destination,
    attempts: shipment.attempts,
    failureReason: shipment.failureReason,
    dispatchDate: shipment.dispatchDate,
    estimatedDeliveryAt: shipment.estimatedDeliveryAt,
    deliveredAt: shipment.deliveredAt,
    proofNote: shipment.proofNote,
    createdAt: shipment.createdAt,
    rider: shipment.rider
      ? {
          id: shipment.rider.id,
          fullName: shipment.rider.fullName,
          phone: shipment.rider.phone,
          vehicleType: shipment.rider.vehicleType,
          vehiclePlate: shipment.rider.vehiclePlate,
        }
      : null,
    events: shipment.events.map((e) => ({
      id: e.id,
      status: e.status,
      description: e.description,
      location: e.location,
      createdAt: e.createdAt,
    })),
  };
}

export function toOrderView(
  order: OrderWithRelations,
  options: { includePaymentInstructions?: boolean } = {},
) {
  const now = new Date();
  const returnDeadline = order.deliveredAt
    ? new Date(order.deliveredAt.getTime() + order.returnWindowDays * DAY_MS)
    : null;
  const openReturn = order.returnRequests.find((r) =>
    ["REQUESTED", "APPROVED", "RECEIVED", "INSPECTED"].includes(r.status),
  );
  const deliveredLike = order.status === "DELIVERED" || order.status === "COMPLETED";
  const windowClosed =
    !order.deliveredAt ||
    now.getTime() > order.deliveredAt.getTime() + order.returnWindowDays * DAY_MS;
  const canRequestReturn = deliveredLike && !openReturn && !windowClosed;
  let returnEligibleReason: string | null = null;
  if (!deliveredLike) {
    returnEligibleReason = "Returns can be requested once the order has been delivered.";
  } else if (openReturn) {
    returnEligibleReason = "A return request is already open for this order.";
  } else if (windowClosed) {
    returnEligibleReason = `The ${order.returnWindowDays}-day return window has closed.`;
  }

  const amountPaid = Number(order.amountPaid);
  const grandTotal = Number(order.grandTotal);
  const refundedTotal = Number(order.refundedTotal);

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    statusLabel: orderStatusLabel(order.status),
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    paymentMethodLabel: paymentMethodLabel(order.paymentMethod),
    currency: order.currency,
    isGuest: order.isGuest,
    userId: order.userId,
    customer: {
      name: order.customerName,
      email: order.email,
      phone: order.phone,
    },
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      sellerId: item.sellerId,
      sellerOrderId: item.sellerOrderId,
      productName: item.productName,
      productSlug: item.productSlug,
      variantTitle: item.variantTitle,
      sku: item.sku,
      image: item.image,
      options: item.options,
      unitPrice: Number(item.unitPrice),
      quantity: item.quantity,
      lineTotal: Number(item.lineTotal),
      returnedQuantity: item.returnedQuantity,
      returnableQuantity: item.quantity - item.returnedQuantity,
    })),
    totals: {
      subtotal: Number(order.subtotal),
      catalogSavings: Number(order.catalogSavings),
      couponDiscount: Number(order.couponDiscount),
      tax: Number(order.taxTotal),
      deliveryFee: Number(order.deliveryFee),
      grandTotal,
      amountPaid,
      refundedTotal,
      balanceDue: roundMoney(Math.max(0, grandTotal - amountPaid)),
    },
    couponCode: order.couponCode,
    shippingAddress: order.shippingAddress,
    notes: order.notes,
    deliveryInstructions: order.deliveryInstructions,
    delivery: {
      methodId: order.deliveryMethodId,
      methodName: order.deliveryMethodName ?? order.deliveryMethod?.name ?? null,
      zoneId: order.deliveryZoneId,
      zoneName: order.deliveryZone?.name ?? null,
    },
    trackingNumber: order.trackingNumber,
    placedAt: order.placedAt,
    confirmedAt: order.confirmedAt,
    dispatchedAt: order.dispatchedAt,
    deliveredAt: order.deliveredAt,
    completedAt: order.completedAt,
    cancelledAt: order.cancelledAt,
    cancelReason: order.cancelReason,
    canRequestCancellation:
      ["CONFIRMED", "PROCESSING", "PACKED"].includes(order.status) &&
      order.cancellationRequestStatus !== "REQUESTED",
    cancellation: {
      requestedAt: order.cancellationRequestedAt,
      reason: order.cancellationRequestReason,
      status: order.cancellationRequestStatus,
      decisionNote: order.cancellationDecisionNote,
    },
    taxInvoiceNumber: order.taxInvoiceNumber,
    returnWindowDays: order.returnWindowDays,
    returnDeadline,
    canRequestReturn,
    returnEligibleReason,
    canCancel: isCustomerCancellable(order.status),
    payments: order.payments.map((p) =>
      toPaymentView(p, Boolean(options.includePaymentInstructions)),
    ),
    statusHistory: order.statusHistory.map((h) => ({
      id: h.id,
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      note: h.note,
      createdAt: h.createdAt,
    })),
    shipments: order.shipments.map(toShipmentSummary),
    shipment: order.shipments[0] ? toShipmentSummary(order.shipments[0]) : null,
    subOrders: order.sellerOrders.map((so) => {
      const shipment = order.shipments.find((s) => s.sellerOrderId === so.id) ?? null;
      return {
        id: so.id,
        code: so.code,
        seller: so.seller,
        status: so.status,
        statusLabel: orderStatusLabel(so.status),
        currency: so.currency,
        subtotal: Number(so.subtotal),
        couponDiscount: Number(so.couponDiscount),
        taxTotal: Number(so.taxTotal),
        deliveryFee: Number(so.deliveryFee),
        grandTotal: Number(so.grandTotal),
        commissionTotal: Number(so.commissionTotal),
        netEarning: Number(so.netEarning),
        handoverMethod: so.handoverMethod,
        handedOverAt: so.handedOverAt,
        handoverNote: so.handoverNote,
        trackingNumber: so.trackingNumber ?? shipment?.trackingNumber ?? null,
        dispatchedAt: so.dispatchedAt,
        deliveredAt: so.deliveredAt,
        completedAt: so.completedAt,
        cancelledAt: so.cancelledAt,
        cancelReason: so.cancelReason,
        createdAt: so.createdAt,
        shipment: shipment ? toShipmentSummary(shipment) : null,
        handoverLogs: so.handoverLogs.map((log) => ({
          id: log.id,
          method: log.method,
          note: log.note,
          proofUrl: log.proofUrl,
          parcelCount: log.parcelCount,
          createdAt: log.createdAt,
        })),
      };
    }),
    returnRequests: order.returnRequests.map((r) => ({
      id: r.id,
      reference: r.reference,
      status: r.status,
      reason: r.reason,
      description: r.description,
      refundAmount: r.refundAmount !== null ? Number(r.refundAmount) : null,
      decisionNote: r.decisionNote,
      inspectedNote: r.inspectedNote,
      receivedAt: r.receivedAt,
      preferredMethod: r.preferredMethod,
      scheduledAt: r.scheduledAt,
      returnShippingCost: Number(r.returnShippingCost),
      appealDecision: r.appealDecision,
      appealNote: r.appealNote,
      canAppeal: r.status === "INSPECTION_FAILED" && !r.appealDecision,
      createdAt: r.createdAt,
      items: r.items.map((ri) => {
        const orderItem = order.items.find((oi) => oi.id === ri.orderItemId);
        return {
          id: ri.id,
          orderItemId: ri.orderItemId,
          quantity: ri.quantity,
          productName: orderItem?.productName ?? "Item",
          variantTitle: orderItem?.variantTitle ?? "",
        };
      }),
    })),
    refunds: order.refunds.map((r) => ({
      id: r.id,
      reference: r.reference,
      amount: Number(r.amount),
      status: r.status,
      reason: r.reason,
      destination: r.destination,
      decisionNote: r.decisionNote,
      destinationVerifiedAt: r.destinationVerifiedAt,
      processedAt: r.processedAt,
      createdAt: r.createdAt,
    })),
    allowedNextStatuses: ORDER_TRANSITIONS[order.status].filter(
      (s) => !WORKFLOW_MANAGED.includes(s),
    ),
    refundableRemaining: roundMoney(Math.max(0, amountPaid - refundedTotal)),
    refundStatusAfterNext:
      refundedTotal > 0 ? orderStatusAfterRefund(refundedTotal, grandTotal) : null,
  };
}

// ---------------------------------------------------------------- Checkout preview

export const checkoutPreviewSchema = z.object({
  deliveryMethodId: z.string().trim().optional().nullable(),
  deliveryZoneId: z.string().trim().optional().nullable(),
  district: z.string().trim().max(120).optional().nullable(),
});

type DeliveryMethodRecord = Prisma.DeliveryMethodGetPayload<object>;
type DeliveryZoneRecord = Prisma.DeliveryZoneGetPayload<object>;

async function loadDeliveryMethodsAndZones(): Promise<{
  methods: DeliveryMethodRecord[];
  zones: DeliveryZoneRecord[];
}> {
  const [methods, zones] = await Promise.all([
    prisma.deliveryMethod.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { baseFee: "asc" }],
    }),
    prisma.deliveryZone.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { methods, zones };
}

function feeForMethod(
  method: DeliveryMethodRecord,
  zone: DeliveryZoneRecord | null,
  context: { subtotal: number; weightGrams: number },
): number {
  return computeDeliveryFee(
    {
      baseFee: Number(method.baseFee),
      perKgFee: method.perKgFee !== null ? Number(method.perKgFee) : null,
      freeThreshold: method.freeThreshold !== null ? Number(method.freeThreshold) : null,
      feeOverride:
        zone && zone.feeOverride !== null && zone.feeOverride !== undefined
          ? Number(zone.feeOverride)
          : null,
    },
    context,
  );
}

export async function getCheckoutPreview(
  owner: CartOwner,
  input: z.infer<typeof checkoutPreviewSchema>,
) {
  const settings = await getSettings();
  const cart = await getCartView(owner);
  const { methods, zones } = await loadDeliveryMethodsAndZones();

  const variantIds = cart.items.map((item) => item.variantId);
  const weightRows = variantIds.length
    ? await prisma.productVariant.findMany({
        where: { id: { in: variantIds } },
        select: { id: true, product: { select: { weightGrams: true } } },
      })
    : [];
  let weightGrams = 0;
  for (const item of cart.items) {
    const row = weightRows.find((w) => w.id === item.variantId);
    weightGrams += (row?.product.weightGrams ?? 0) * item.quantity;
  }

  const subtotal = cart.summary.subtotal;
  const lines = cart.items.map((item) => ({
    unitPrice: item.unitPrice,
    quantity: item.quantity,
    available: item.available,
  }));
  const couponValidation = cart.coupon?.code
    ? await validateCoupon(
        cart.coupon.code,
        subtotal,
        owner.userId,
        cart.items
          .filter((item) => item.available)
          .map((item) => ({
            productId: item.productId,
            categoryId: item.categoryId,
            lineTotal: roundMoney(item.unitPrice * item.quantity),
          })),
      )
    : null;
  const couponRule = couponValidation?.valid ? couponValidation.coupon : null;

  const selectedMethod =
    (input.deliveryMethodId
      ? methods.find((m) => m.id === input.deliveryMethodId)
      : undefined) ??
    methods[0] ??
    null;
  let selectedZone: DeliveryZoneRecord | null = null;
  if (input.deliveryZoneId) {
    selectedZone = zones.find((z) => z.id === input.deliveryZoneId) ?? null;
  } else if (input.district) {
    selectedZone = matchZone(input.district, zones);
  }

  const context = { subtotal, weightGrams };
  const deliveryFee = selectedMethod
    ? feeForMethod(selectedMethod, selectedZone, context)
    : 0;
  const totals = calculateTotals(lines, {
    coupon: couponRule,
    taxRateBps: settings.taxRateBps,
    deliveryFee,
    savings: cart.summary.catalogSavings,
  });

  const blockers: string[] = [];
  if (settings.operatingStatus === "MAINTENANCE") {
    blockers.push("The store is temporarily unavailable for new orders.");
  }
  if (cart.items.length === 0) {
    blockers.push("Your cart is empty.");
  }
  for (const item of cart.items) {
    if (item.stockWarning) blockers.push(`${item.productName}: ${item.stockWarning}`);
  }

  const window = selectedMethod
    ? deliveryWindow(
        new Date(),
        selectedMethod.estimatedMinDays,
        selectedMethod.estimatedMaxDays,
      )
    : null;

  return {
    items: cart.items,
    currency: settings.currency,
    summary: {
      ...totals,
      couponMessage: cart.coupon?.valid === false ? cart.coupon.message : null,
    },
    coupon: couponRule
      ? { code: couponRule.code, valid: true, discount: totals.couponDiscount }
      : cart.coupon,
    deliveryMethods: methods.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      description: m.description,
      baseFee: Number(m.baseFee),
      perKgFee: m.perKgFee !== null ? Number(m.perKgFee) : null,
      freeThreshold: m.freeThreshold !== null ? Number(m.freeThreshold) : null,
      estimatedMinDays: m.estimatedMinDays,
      estimatedMaxDays: m.estimatedMaxDays,
      fee: feeForMethod(m, selectedZone, context),
    })),
    deliveryZones: zones.map((z) => ({
      id: z.id,
      name: z.name,
      districts: z.districts,
      feeOverride: z.feeOverride !== null ? Number(z.feeOverride) : null,
    })),
    delivery: {
      deliveryMethodId: selectedMethod?.id ?? null,
      deliveryMethodName: selectedMethod?.name ?? null,
      deliveryZoneId: selectedZone?.id ?? null,
      deliveryZoneName: selectedZone?.name ?? null,
      deliveryFee,
      estimatedMinDays: selectedMethod?.estimatedMinDays ?? null,
      estimatedMaxDays: selectedMethod?.estimatedMaxDays ?? null,
      estimatedEarliest: window?.earliest ?? null,
      estimatedLatest: window?.latest ?? null,
    },
    paymentMethods: settings.paymentMethodsEnabled.map((m) => ({
      value: m,
      label: paymentMethodLabel(m),
      unavailableReason:
        m === "CASH_ON_DELIVERY" &&
        settings.codMaxAmount !== null &&
        settings.codMaxAmount > 0 &&
        totals.grandTotal > settings.codMaxAmount
          ? `Cash on delivery is available for orders up to ${settings.codMaxAmount.toLocaleString()} ${settings.currency}.`
          : null,
    })),
    guestCheckoutEnabled: settings.guestCheckoutEnabled,
    returnWindowDays: settings.returnWindowDays,
    canCheckout: blockers.length === 0,
    blockers,
  };
}

// ---------------------------------------------------------------- Place order

export const placeOrderSchema = z.object({
  customerName: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.string().trim().email("Enter a valid email address").max(254),
  phone: z.string().trim().min(7, "Enter a valid phone number").max(30),
  deliveryMethodId: z.string().trim().min(1, "Choose a delivery method"),
  deliveryZoneId: z.string().trim().optional().nullable(),
  shippingAddress: z.object({
    fullName: z.string().trim().max(120).optional().default(""),
    phone: z.string().trim().max(30).optional().default(""),
    line1: z.string().trim().min(3, "Enter the street address").max(200),
    line2: z.string().trim().max(200).optional().nullable().or(z.literal("")),
    city: z.string().trim().min(2, "Enter the town or city").max(100),
    district: z.string().trim().min(2, "Choose the district").max(100),
    notes: z.string().trim().max(300).optional().nullable().or(z.literal("")),
  }),
  paymentMethod: z.enum([
    "MTN_MOBILE_MONEY",
    "AIRTEL_MONEY",
    "CARD",
    "BANK_TRANSFER",
    "CASH_ON_DELIVERY",
  ]),
  couponCode: z.string().trim().max(60).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  deliveryInstructions: z.string().trim().max(500).optional().nullable(),
  idempotencyKey: z.string().trim().max(80).optional().nullable(),
});

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;

export type PlaceOrderResult = {
  order: OrderView;
  payment: PaymentView | null;
  existing?: boolean;
};

export async function placeOrder(
  input: PlaceOrderInput,
  actor: { userId?: string | null; guestToken?: string | null },
): Promise<PlaceOrderResult> {
  const settings = await getSettings();
  if (settings.operatingStatus === "MAINTENANCE") {
    throw new AppError(
      "The store is temporarily unavailable for new orders. Please try again shortly.",
      503,
      "STORE_MAINTENANCE",
    );
  }
  const isGuest = !actor.userId;
  if (isGuest && !settings.guestCheckoutEnabled) {
    throw new AppError(
      "Guest checkout is disabled. Please sign in to place your order.",
      403,
      "GUEST_CHECKOUT_DISABLED",
    );
  }
  if (!settings.paymentMethodsEnabled.includes(input.paymentMethod)) {
    throw new AppError(
      "The selected payment method is not available.",
      422,
      "PAYMENT_METHOD_UNAVAILABLE",
    );
  }
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const customerName = input.customerName.trim();

  if (input.idempotencyKey) {
    const existing = await prisma.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: orderInclude,
    });
    if (existing) {
      const order = toOrderView(existing, { includePaymentInstructions: true });
      return {
        order,
        payment: order.payments[0] ?? null,
        existing: true,
      };
    }
  }
  if (!actor.userId && !actor.guestToken) {
    throw new AppError("Your cart is empty.", 422, "CART_EMPTY");
  }

  const isCod = input.paymentMethod === "CASH_ON_DELIVERY";
  const requestedCoupon = (input.couponCode ?? "").trim().toUpperCase();

  const outcome = await prisma.$transaction(
    async (tx) => {
      const cart = await tx.cart.findUnique({
        where: actor.userId
          ? { userId: actor.userId }
          : { guestToken: actor.guestToken! },
        include: {
          items: {
            where: { state: "ACTIVE" },
            orderBy: { createdAt: "asc" },
            include: {
              variant: {
                include: {
                  product: {
                    include: {
                      images: {
                        orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
                        take: 1,
                      },
                      seller: {
                        select: { id: true, businessName: true, status: true, commissionRate: true },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });
      if (!cart || cart.items.length === 0) {
        throw new AppError("Your cart is empty.", 422, "CART_EMPTY");
      }

      let subtotal = 0;
      let savings = 0;
      let weightGrams = 0;
      const lineData: Array<{
        item: (typeof cart.items)[number];
        variant: (typeof cart.items)[number]["variant"];
        product: (typeof cart.items)[number]["variant"]["product"];
        sellerId: string | null;
        unitPrice: number;
        lineTotal: number;
      }> = [];

      for (const item of cart.items) {
        const variant = item.variant;
        const product = variant.product;
        if (product.status !== "ACTIVE" || !variant.isActive) {
          throw new AppError(
            `${product.name} is no longer available. Please remove it from your cart.`,
            409,
            "PRODUCT_UNAVAILABLE",
            { variantId: variant.id },
          );
        }
        if (product.sellerId) {
          if (
            !product.seller ||
            product.seller.status !== "APPROVED" ||
            product.approvalStatus !== "APPROVED"
          ) {
            throw new AppError(
              `${product.name} is no longer available from its seller. Please remove it from your cart.`,
              409,
              "PRODUCT_UNAVAILABLE",
              { variantId: variant.id },
            );
          }
        }
        if (variant.stockQuantity < item.quantity) {
          throw new AppError(
            variant.stockQuantity <= 0
              ? `${product.name} is out of stock.`
              : `Only ${variant.stockQuantity} unit${variant.stockQuantity === 1 ? "" : "s"} of ${product.name} available.`,
            409,
            "INSUFFICIENT_STOCK",
            { variantId: variant.id, available: Math.max(0, variant.stockQuantity) },
          );
        }
        const unitPrice = Number(variant.priceOverride ?? product.currentPrice);
        const originalPrice = Number(product.price);
        const lineTotal = roundMoney(unitPrice * item.quantity);
        subtotal = roundMoney(subtotal + lineTotal);
        if (originalPrice > unitPrice) {
          savings += (originalPrice - unitPrice) * item.quantity;
        }
        weightGrams += (product.weightGrams ?? 0) * item.quantity;
        lineData.push({
          item,
          variant,
          product,
          sellerId: product.sellerId,
          unitPrice,
          lineTotal,
        });
      }
      savings = roundMoney(savings);

      const method = await tx.deliveryMethod.findUnique({
        where: { id: input.deliveryMethodId },
      });
      if (!method || !method.isActive) {
        throw new AppError(
          "The selected delivery method is not available.",
          422,
          "DELIVERY_METHOD_UNAVAILABLE",
        );
      }
      let zone: DeliveryZoneRecord | null = null;
      if (input.deliveryZoneId) {
        zone = await tx.deliveryZone.findUnique({ where: { id: input.deliveryZoneId } });
        if (!zone || !zone.isActive) {
          throw new AppError(
            "The selected delivery zone is not available.",
            422,
            "DELIVERY_ZONE_UNAVAILABLE",
          );
        }
      } else {
        const zones = await tx.deliveryZone.findMany({ where: { isActive: true } });
        zone = matchZone(input.shippingAddress.district, zones);
      }
      const deliveryFee = feeForMethod(method, zone, { subtotal, weightGrams });

      let couponRule = null;
      let couponId: string | null = null;
      let couponCode: string | null = null;
      if (requestedCoupon) {
        const validation = await validateCoupon(
          requestedCoupon,
          subtotal,
          actor.userId ?? null,
          lineData.map((l) => ({
            productId: l.product.id,
            categoryId: l.product.categoryId,
            lineTotal: l.lineTotal,
          })),
        );
        if (validation.valid && validation.coupon && validation.id) {
          couponRule = validation.coupon;
          couponId = validation.id;
          couponCode = validation.coupon.code;
        } else if (input.couponCode) {
          throw new AppError(
            validation.message ?? "This coupon code is not valid.",
            422,
            "COUPON_INVALID",
          );
        }
      }

      const totals = calculateTotals(
        lineData.map((l) => ({
          unitPrice: l.unitPrice,
          quantity: l.item.quantity,
          available: true,
        })),
        {
          coupon: couponRule,
          taxRateBps: settings.taxRateBps,
          deliveryFee,
          savings,
        },
      );
      const grandTotal = totals.grandTotal;

      if (
        isCod &&
        settings.codMaxAmount !== null &&
        settings.codMaxAmount > 0 &&
        grandTotal > settings.codMaxAmount
      ) {
        throw new AppError(
          `Cash on delivery is only available for orders up to ${settings.codMaxAmount.toLocaleString()} ${settings.currency}. Please choose another payment method.`,
          422,
          "COD_LIMIT_EXCEEDED",
        );
      }

      if (couponId && totals.couponDiscount > 0) {
        const couponRecord = await tx.coupon.findUnique({ where: { id: couponId } });
        if (!couponRecord) {
          throw new AppError("This coupon code is not valid.", 422, "COUPON_INVALID");
        }
        const updated = await tx.coupon.updateMany({
          where: {
            id: couponId,
            isActive: true,
            ...(couponRecord.maxUses !== null
              ? { usedCount: { lt: couponRecord.maxUses } }
              : {}),
          },
          data: { usedCount: { increment: 1 } },
        });
        if (updated.count === 0) {
          throw new AppError(
            "This coupon has reached its usage limit.",
            422,
            "COUPON_INVALID",
          );
        }
      } else {
        couponRule = null;
        couponId = null;
        couponCode = null;
      }

      const now = new Date();
      const orderNumber = orderNumberFor(now);
      const trackingNumber = `TRK-${orderNumber.slice(3)}`;
      const window = deliveryWindow(now, method.estimatedMinDays, method.estimatedMaxDays);
      const isFree = grandTotal <= 0;
      const initialStatus: OrderStatus = isFree || isCod ? "CONFIRMED" : "AWAITING_PAYMENT";
      const paymentStatus = isFree ? "SUCCESSFUL" : "PENDING";
      const address = {
        fullName: input.shippingAddress.fullName || customerName,
        phone: input.shippingAddress.phone || phone,
        line1: input.shippingAddress.line1,
        line2: input.shippingAddress.line2 || null,
        city: input.shippingAddress.city,
        district: input.shippingAddress.district,
        notes: input.shippingAddress.notes || null,
      };

      const order = await tx.order.create({
        data: {
          orderNumber,
          userId: actor.userId ?? null,
          customerName,
          email,
          phone,
          isGuest,
          status: initialStatus,
          paymentMethod: input.paymentMethod,
          paymentStatus,
          currency: settings.currency,
          subtotal: totals.subtotal,
          catalogSavings: totals.catalogSavings,
          couponDiscount: totals.couponDiscount,
          taxTotal: totals.tax,
          deliveryFee: totals.deliveryFee,
          grandTotal,
          couponCode: totals.couponDiscount > 0 ? couponCode : null,
          couponId: totals.couponDiscount > 0 ? couponId : null,
          deliveryMethodId: method.id,
          deliveryMethodName: method.name,
          deliveryZoneId: zone?.id ?? null,
          shippingAddress: address as object,
          notes: input.notes || null,
          deliveryInstructions: input.deliveryInstructions || null,
          idempotencyKey: input.idempotencyKey || null,
          trackingNumber,
          returnWindowDays: settings.returnWindowDays,
          placedAt: now,
          confirmedAt: isFree || isCod ? now : null,
          items: {
            create: lineData.map((l) => ({
              productId: l.product.id,
              variantId: l.variant.id,
              sellerId: l.product.sellerId ?? null,
              productName: l.product.name,
              productSlug: l.product.slug,
              variantTitle: l.variant.title,
              sku: l.variant.sku,
              image: l.product.images[0]?.url ?? null,
              options: {
                size: l.variant.size,
                color: l.variant.color,
                model: l.variant.model,
                material: l.variant.material,
                storageCapacity: l.variant.storageCapacity,
              } as object,
              unitPrice: l.unitPrice,
              quantity: l.item.quantity,
              lineTotal: l.lineTotal,
              productSnapshot: {
                productId: l.product.id,
                variantId: l.variant.id,
                name: l.product.name,
                slug: l.product.slug,
                sku: l.product.sku,
                variantSku: l.variant.sku,
                categoryId: l.product.categoryId,
                brandId: l.product.brandId,
                weightGrams: l.product.weightGrams,
                unitPrice: l.unitPrice,
              } as object,
            })),
          },
        },
      });

      for (const l of lineData) {
        const decremented = await tx.productVariant.updateMany({
          where: {
            id: l.variant.id,
            isActive: true,
            stockQuantity: { gte: l.item.quantity },
          },
          data: { stockQuantity: { decrement: l.item.quantity } },
        });
        if (decremented.count === 0) {
          throw new AppError(
            `Only ${Math.max(0, l.variant.stockQuantity)} unit${l.variant.stockQuantity === 1 ? "" : "s"} of ${l.product.name} available.`,
            409,
            "INSUFFICIENT_STOCK",
            { variantId: l.variant.id },
          );
        }
        const after = await tx.productVariant.findUnique({
          where: { id: l.variant.id },
          select: { stockQuantity: true },
        });
        await tx.stockMovement.create({
          data: {
            variantId: l.variant.id,
            type: "SALE",
            quantityDelta: -l.item.quantity,
            quantityBefore: l.variant.stockQuantity,
            quantityAfter: after?.stockQuantity ?? l.variant.stockQuantity - l.item.quantity,
            reason: `Order ${orderNumber}`,
            reference: orderNumber,
            userId: actor.userId ?? null,
          },
        });
        await tx.product.update({
          where: { id: l.product.id },
          data: { salesCount: { increment: l.item.quantity } },
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: null,
          toStatus: "PENDING",
          note: "Order placed",
          changedById: actor.userId ?? null,
        },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: "PENDING",
          toStatus: initialStatus,
          note: isFree
            ? "Order confirmed (no payment required)"
            : isCod
              ? "Order confirmed — cash on delivery"
              : `Awaiting payment (${paymentMethodLabel(input.paymentMethod)})`,
          changedById: actor.userId ?? null,
        },
      });

      if (couponId && totals.couponDiscount > 0) {
        await tx.couponRedemption.create({
          data: { couponId, userId: actor.userId ?? null, orderId: order.id },
        });
      }

      const payment = await tx.payment.create({
        data: isFree
          ? {
              orderId: order.id,
              reference: newReference("PAY"),
              provider: "free",
              method: input.paymentMethod,
              amount: 0,
              currency: settings.currency,
              status: "SUCCESSFUL",
              providerTransactionId: `FREE-${orderNumber}`,
              payerName: customerName,
              payerPhone: phone,
              processedAt: now,
            }
          : {
              orderId: order.id,
              reference: newReference(isCod ? "COD" : "PAY"),
              provider: isCod ? "cod" : providerFor(input.paymentMethod),
              method: input.paymentMethod,
              amount: grandTotal,
              currency: settings.currency,
              status: "PENDING",
              payerName: customerName,
              payerPhone: phone,
            },
      });

      const platformKey = "__platform__";
      const groups = new Map<string, typeof lineData>();
      for (const l of lineData) {
        const key = l.product.sellerId ?? platformKey;
        const list = groups.get(key) ?? [];
        list.push(l);
        groups.set(key, list);
      }
      const partKeys = Array.from(groups.keys());
      const partWeights = partKeys.map((key) => ({
        key,
        weight: (groups.get(key) ?? []).reduce((sum, l) => sum + l.lineTotal, 0),
      }));
      const couponAlloc = allocateByWeight(totals.couponDiscount, partWeights);
      const taxAlloc = allocateByWeight(totals.tax, partWeights);
      const deliveryAlloc = allocateByWeight(totals.deliveryFee, partWeights);

      const sellerIds = partKeys.filter((k) => k !== platformKey);
      const commissionRules = await loadCommissionRules(tx, sellerIds, now);
      let sellerSequence = 0;
      const sellerShipments: Array<{ sellerOrderId: string; trackingNumber: string }> = [];
      for (const sellerId of sellerIds) {
        const groupLines = groups.get(sellerId) ?? [];
        sellerSequence += 1;
        const groupSubtotal = roundMoney(groupLines.reduce((sum, l) => sum + l.lineTotal, 0));
        const couponShare = couponAlloc[sellerId] ?? 0;
        const taxShare = taxAlloc[sellerId] ?? 0;
        const deliveryShare = deliveryAlloc[sellerId] ?? 0;
        const grandShare = roundMoney(groupSubtotal - couponShare + taxShare + deliveryShare);
        const itemCoupons = allocateByWeight(
          couponShare,
          groupLines.map((l, idx) => ({ key: String(idx), weight: l.lineTotal })),
        );
        let commissionTotal = 0;
        for (let idx = 0; idx < groupLines.length; idx += 1) {
          const l = groupLines[idx];
          const override =
            l.product.seller?.commissionRate !== null &&
            l.product.seller?.commissionRate !== undefined
              ? Number(l.product.seller.commissionRate)
              : null;
          const rate = commissionRateFor(
            commissionRules,
            sellerId,
            l.product.categoryId,
            override,
          );
          const taxableLine = roundMoney(l.lineTotal - (itemCoupons[String(idx)] ?? 0));
          const commissionAmount = roundMoney((taxableLine * rate) / 100);
          const sellerEarning = roundMoney(taxableLine - commissionAmount);
          commissionTotal = roundMoney(commissionTotal + commissionAmount);
          await tx.orderItem.updateMany({
            where: { orderId: order.id, variantId: l.variant.id },
            data: { sellerId, commissionRate: rate, commissionAmount, sellerEarning },
          });
        }
        const code = `${orderNumber}-S${sellerSequence}`;
        const sellerTracking = `${trackingNumber}-S${sellerSequence}`;
        const sellerOrder = await tx.sellerOrder.create({
          data: {
            code,
            orderId: order.id,
            sellerId,
            status: initialStatus,
            currency: settings.currency,
            subtotal: groupSubtotal,
            couponDiscount: couponShare,
            taxTotal: taxShare,
            deliveryFee: deliveryShare,
            grandTotal: grandShare,
            commissionTotal,
            netEarning: roundMoney(groupSubtotal - couponShare - commissionTotal),
            trackingNumber: sellerTracking,
          },
        });
        await tx.orderItem.updateMany({
          where: { orderId: order.id, sellerId, sellerOrderId: null },
          data: { sellerOrderId: sellerOrder.id },
        });
        sellerShipments.push({ sellerOrderId: sellerOrder.id, trackingNumber: sellerTracking });
      }

      const hasPlatformItems = groups.has(platformKey);
      if (hasPlatformItems) {
        await tx.shipment.create({
          data: {
            orderId: order.id,
            trackingNumber,
            status: "PENDING",
            methodName: method.name,
            zoneName: zone?.name ?? null,
            recipientName: address.fullName,
            destination: address as object,
            estimatedDeliveryAt: window.latest,
            events: {
              create: {
                status: "PENDING",
                description: "Shipment created and awaiting dispatch",
              },
            },
          },
        });
      } else if (sellerShipments.length > 0) {
        await tx.order.update({
          where: { id: order.id },
          data: { trackingNumber: sellerShipments[0].trackingNumber },
        });
      }
      for (const parcel of sellerShipments) {
        await tx.shipment.create({
          data: {
            orderId: order.id,
            sellerOrderId: parcel.sellerOrderId,
            trackingNumber: parcel.trackingNumber,
            status: "PENDING",
            methodName: method.name,
            zoneName: zone?.name ?? null,
            recipientName: address.fullName,
            destination: address as object,
            estimatedDeliveryAt: window.latest,
            events: {
              create: {
                status: "PENDING",
                description: "Seller parcel created and awaiting handover",
              },
            },
          },
        });
      }

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      await tx.cart.update({ where: { id: cart.id }, data: { couponCode: null } });

      const fresh = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: orderInclude,
      });
      return { order: fresh, payment };
    },
    { timeout: 20000 },
  );
  invalidateCatalogCache(["catalog", "products"]);

  const view = toOrderView(outcome.order, { includePaymentInstructions: true });
  const paymentView = view.payments.find((p) => p.id === outcome.payment.id) ?? null;

  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "order_placed",
    entityType: "Order",
    entityId: view.id,
    metadata: {
      orderNumber: view.orderNumber,
      grandTotal: view.totals.grandTotal,
      paymentMethod: view.paymentMethod,
      isGuest: view.isGuest,
    },
  });

  const isConfirmed = view.status === "CONFIRMED";
  await notify({
    userId: actor.userId ?? null,
    email: view.customer.email,
    phone: view.customer.phone,
    isRegistered: Boolean(actor.userId),
    category: "orderUpdates",
    type: isConfirmed ? "ORDER_CONFIRMED" : "ORDER_PLACED",
    title: isConfirmed ? "Order confirmed" : "Order received — complete payment",
    body: isConfirmed
      ? `Thank you for your order ${view.orderNumber}. Total: ${view.totals.grandTotal.toLocaleString()} ${view.currency}${isCod ? " (pay cash on delivery)" : ""}.`
      : `Your order ${view.orderNumber} has been received. Please complete payment of ${view.totals.grandTotal.toLocaleString()} ${view.currency} using reference ${paymentView?.reference ?? "shown on your order page"}.`,
    data: {
      orderId: view.id,
      orderNumber: view.orderNumber,
      orderPath: `/orders/${view.orderNumber}`,
      reference: paymentView?.reference ?? null,
    },
  });
  await notifyAdmins({
    category: "orderUpdates",
    type: "NEW_ORDER",
    title: "New order received",
    body: `Order ${view.orderNumber} for ${view.totals.grandTotal.toLocaleString()} ${view.currency} (${view.paymentMethodLabel}) was placed by ${view.customer.name}.`,
    data: { orderId: view.id, orderNumber: view.orderNumber },
  });

  return { order: view, payment: paymentView, existing: false };
}

// ---------------------------------------------------------------- Queries

export const adminOrderQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES as [string, ...string[]]).optional(),
  paymentStatus: z
    .enum(["PENDING", "PROCESSING", "SUCCESSFUL", "FAILED", "CANCELLED", "EXPIRED", "REFUNDED"])
    .optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
});

export async function listOrdersAdmin(input: z.infer<typeof adminOrderQuerySchema>) {
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 20;
  const where: Prisma.OrderWhereInput = {};
  if (input.status) where.status = input.status as OrderStatus;
  if (input.paymentStatus) where.paymentStatus = input.paymentStatus;
  if (input.search) {
    where.OR = [
      { orderNumber: { contains: input.search, mode: "insensitive" } },
      { customerName: { contains: input.search, mode: "insensitive" } },
      { email: { contains: input.search, mode: "insensitive" } },
      { phone: { contains: input.search, mode: "insensitive" } },
      { trackingNumber: { contains: input.search, mode: "insensitive" } },
    ];
  }
  if (input.from || input.to) {
    const range: Prisma.DateTimeFilter = {};
    if (input.from) {
      const from = new Date(input.from);
      if (Number.isNaN(from.getTime())) {
        throw new AppError("from is not a valid date", 422, "INVALID_DATE");
      }
      range.gte = from;
    }
    if (input.to) {
      const to = new Date(input.to);
      if (Number.isNaN(to.getTime())) {
        throw new AppError("to is not a valid date", 422, "INVALID_DATE");
      }
      to.setUTCHours(23, 59, 59, 999);
      range.lte = to;
    }
    where.placedAt = range;
  }
  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { placedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: orderInclude,
    }),
    prisma.order.count({ where }),
  ]);
  return {
    items: orders.map((o) => toOrderView(o)),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function listOrdersForUser(
  userId: string,
  options: { page?: number; pageSize?: number } = {},
) {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 10));
  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where: { userId },
      orderBy: { placedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: orderInclude,
    }),
    prisma.order.count({ where: { userId } }),
  ]);
  return {
    items: orders.map((o) => toOrderView(o, { includePaymentInstructions: true })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

async function findOrderByIdOrNumber(idOrNumber: string, where: Prisma.OrderWhereInput = {}) {
  return prisma.order.findFirst({
    where: {
      ...where,
      OR: [{ id: idOrNumber }, { orderNumber: idOrNumber.toUpperCase() }],
    },
    include: orderInclude,
  });
}

export async function getOrderForUser(idOrNumber: string, userId: string): Promise<OrderView> {
  const order = await findOrderByIdOrNumber(idOrNumber, { userId });
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  return toOrderView(order, { includePaymentInstructions: true });
}

export async function getOrderForAdmin(idOrNumber: string): Promise<OrderView> {
  const order = await findOrderByIdOrNumber(idOrNumber);
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  return toOrderView(order);
}

export async function getOrderForGuest(
  orderNumber: string,
  token: string | null | undefined,
): Promise<OrderView> {
  const normalized = orderNumber.trim().toUpperCase();
  const email = token ? verifyGuestOrderToken(token, normalized) : null;
  if (!email) {
    throw new AppError("This order access link is invalid or has expired.", 401, "GUEST_TOKEN_INVALID");
  }
  const order = await prisma.order.findFirst({
    where: {
      orderNumber: normalized,
      email: { equals: email, mode: "insensitive" },
      isGuest: true,
    },
    include: orderInclude,
  });
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  return toOrderView(order, { includePaymentInstructions: true });
}

// ---------------------------------------------------------------- Guest tracking (OTP)

export const trackOrderRequestSchema = z.object({
  orderNumber: z.string().trim().min(4, "Enter your order number").max(40),
  email: z.string().trim().email("Enter the email used at checkout").max(254),
});

export const trackOrderVerifySchema = z.object({
  orderNumber: z.string().trim().min(4).max(40),
  email: z.string().trim().email().max(254),
  code: z.string().trim().max(12).optional(),
  token: z.string().trim().max(200).optional(),
});

export async function requestGuestOrderAccess(
  input: z.infer<typeof trackOrderRequestSchema>,
) {
  const orderNumber = input.orderNumber.trim().toUpperCase();
  const email = input.email.trim().toLowerCase();
  const order = await prisma.order.findFirst({
    where: {
      orderNumber,
      email: { equals: email, mode: "insensitive" },
      isGuest: true,
    },
    select: { id: true },
  });
  if (!order) {
    throw new AppError(
      "We could not find a guest order matching that order number and email.",
      404,
      "ORDER_NOT_FOUND",
    );
  }
  const issued = await issueOtp({
    identifier: email,
    purpose: "GUEST_ORDER_ACCESS",
    channel: "email",
  });
  return { sent: true, channel: "email", email, ...devOtpPayload(issued) };
}

export async function verifyGuestOrderAccess(
  input: z.infer<typeof trackOrderVerifySchema>,
) {
  const orderNumber = input.orderNumber.trim().toUpperCase();
  const email = input.email.trim().toLowerCase();
  const order = await prisma.order.findFirst({
    where: {
      orderNumber,
      email: { equals: email, mode: "insensitive" },
      isGuest: true,
    },
    select: { id: true, orderNumber: true },
  });
  if (!order) {
    throw new AppError(
      "We could not find a guest order matching that order number and email.",
      404,
      "ORDER_NOT_FOUND",
    );
  }
  await verifyOtp({
    identifier: email,
    purposes: ["GUEST_ORDER_ACCESS"],
    code: input.code,
    token: input.token,
  });
  return {
    orderNumber: order.orderNumber,
    guestToken: signGuestOrderToken(order.orderNumber, email),
  };
}

// ---------------------------------------------------------------- Cancel

export const cancelOrderSchema = z.object({
  reason: z.string().trim().max(300).optional().nullable(),
});

export async function cancelOrder(
  idOrNumber: string,
  input: z.infer<typeof cancelOrderSchema>,
  actor: {
    userId?: string | null;
    guestEmail?: string | null;
    isStaff?: boolean;
    staffName?: string;
  },
) {
  const order = await findOrderByIdOrNumber(idOrNumber);
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  const isStaff = Boolean(actor.isStaff);
  if (!isStaff) {
    const owns = actor.userId
      ? order.userId === actor.userId
      : Boolean(
          actor.guestEmail &&
            order.isGuest &&
            order.email.toLowerCase() === actor.guestEmail.toLowerCase(),
        );
    if (!owns) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
    if (!isCustomerCancellable(order.status)) {
      throw new AppError(
        `Your order is already ${orderStatusLabel(order.status).toLowerCase()} and can no longer be cancelled. Please contact support for help.`,
        409,
        "ORDER_NOT_CANCELLABLE",
      );
    }
  } else if (!isStaffCancellable(order.status) && order.status !== "DELIVERY_FAILED") {
    throw new AppError(
      `Orders that are ${orderStatusLabel(order.status).toLowerCase()} cannot be cancelled.`,
      409,
      "ORDER_NOT_CANCELLABLE",
    );
  }
  const reason =
    input.reason?.trim() || (isStaff ? "Cancelled by store" : "Cancelled by customer");
  const now = new Date();

  const outcome = await prisma.$transaction(
    async (tx) => {
      const current = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: {
          items: true,
          payments: { orderBy: { createdAt: "desc" } },
          shipments: { orderBy: { createdAt: "asc" } },
          sellerOrders: { select: { id: true, status: true } },
        },
      });
      await restoreOrderItemsStock(tx, current.items, {
        reference: current.orderNumber,
        reason: `Order ${current.orderNumber} cancelled: ${reason}`,
        actorId: actor.userId ?? null,
      });
      await tx.payment.updateMany({
        where: { orderId: current.id, status: { in: ["PENDING", "PROCESSING"] } },
        data: { status: "CANCELLED", failureReason: `Order cancelled: ${reason}` },
      });
      let refund: { id: string; reference: string; amount: number } | null = null;
      if (Number(current.amountPaid) > 0) {
        const successfulPayment = current.payments.find((p) => p.status === "SUCCESSFUL");
        const record = await createRefund(
          {
            orderId: current.id,
            paymentId: successfulPayment?.id ?? null,
            amount: Number(current.amountPaid),
            reason: `Order ${current.orderNumber} cancelled: ${reason}`,
            destination: "Original payment method",
            requestedById: actor.userId ?? null,
          },
          tx,
        );
        refund = {
          id: record.id,
          reference: record.reference,
          amount: Number(record.amount),
        };
      }
      await tx.order.update({
        where: { id: current.id },
        data: { status: "CANCELLED", cancelledAt: now, cancelReason: reason },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: current.id,
          fromStatus: current.status,
          toStatus: "CANCELLED",
          note: `Order cancelled: ${reason}${refund ? ` — refund ${refund.reference} queued` : ""}`,
          changedById: actor.userId ?? null,
        },
      });
      for (const shipment of current.shipments) {
        if (!["DELIVERED", "RETURNED", "CANCELLED"].includes(shipment.status)) {
          await tx.shipment.update({
            where: { id: shipment.id },
            data: { status: "CANCELLED", failureReason: reason },
          });
          await tx.deliveryEvent.create({
            data: {
              shipmentId: shipment.id,
              status: "CANCELLED",
              description: `Order cancelled: ${reason}`,
              createdById: actor.userId ?? null,
            },
          });
        }
      }
      await tx.sellerOrder.updateMany({
        where: {
          orderId: current.id,
          status: { notIn: ["CANCELLED", "DELIVERED", "COMPLETED", "RETURNED"] },
        },
        data: { status: "CANCELLED", cancelledAt: now, cancelReason: reason },
      });
      return { refund };
    },
    { timeout: 15000 },
  );
  invalidateCatalogCache(["catalog", "products"]);

  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "order_cancelled",
    entityType: "Order",
    entityId: order.id,
    metadata: {
      orderNumber: order.orderNumber,
      reason,
      byStaff: isStaff,
      refundQueued: Boolean(outcome.refund),
    },
  });
  await notify({
    userId: order.userId,
    email: order.email,
    phone: order.phone,
    isRegistered: Boolean(order.userId),
    category: "orderUpdates",
    type: "ORDER_CANCELLED",
    title: "Order cancelled",
    body: `Your order ${order.orderNumber} has been cancelled.${outcome.refund ? ` A refund of ${outcome.refund.amount.toLocaleString()} ${order.currency} (${outcome.refund.reference}) has been queued to your original payment method.` : ""}`,
    data: { orderId: order.id, orderNumber: order.orderNumber },
  });
  if (outcome.refund) {
    await notifyAdmins({
      category: "orderUpdates",
      type: "REFUND_REQUESTED",
      title: "Refund awaiting approval",
      body: `Refund ${outcome.refund.reference} of ${outcome.refund.amount.toLocaleString()} ${order.currency} was queued for cancelled order ${order.orderNumber}.`,
      data: { orderId: order.id, orderNumber: order.orderNumber },
    });
  }
  const fresh = await prisma.order.findUniqueOrThrow({
    where: { id: order.id },
    include: orderInclude,
  });
  return {
    order: toOrderView(fresh, { includePaymentInstructions: true }),
    refund: outcome.refund,
  };
}

// ---------------------------------------------------------------- Payment access helper

export async function resolvePaymentAccess(
  orderId: string,
  actor: { userId?: string | null; guestToken?: string | null },
): Promise<{ id: string; orderNumber: string; isGuest: boolean }> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, orderNumber: true, userId: true, isGuest: true, email: true },
  });
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  if (actor.userId && order.userId === actor.userId) {
    return { id: order.id, orderNumber: order.orderNumber, isGuest: order.isGuest };
  }
  if (actor.guestToken && order.isGuest) {
    const email = verifyGuestOrderToken(actor.guestToken, order.orderNumber);
    if (email && email === order.email.toLowerCase()) {
      return { id: order.id, orderNumber: order.orderNumber, isGuest: true };
    }
  }
  throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
}

// ---------------------------------------------------------------- Staff status updates

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES as [string, ...string[]]),
  note: z.string().trim().max(500).optional().nullable(),
  riderId: z.string().trim().optional().nullable(),
  cashReceived: z.coerce.number().nonnegative().optional().nullable(),
  notifyCustomer: z.boolean().optional().default(true),
});

function statusNotification(
  status: OrderStatus,
  order: { orderNumber: string },
  note?: string | null,
): { title: string; body: string } | null {
  switch (status) {
    case "CONFIRMED":
      return {
        title: "Order confirmed",
        body: `Your order ${order.orderNumber} is confirmed and is being prepared.`,
      };
    case "PROCESSING":
      return {
        title: "Order processing",
        body: `We are preparing your order ${order.orderNumber}.`,
      };
    case "PACKED":
      return {
        title: "Order packed",
        body: `Your order ${order.orderNumber} has been packed and is ready for dispatch.`,
      };
    case "DISPATCHED":
      return {
        title: "Order dispatched",
        body: `Your order ${order.orderNumber} has been dispatched and is on its way.`,
      };
    case "OUT_FOR_DELIVERY":
      return {
        title: "Out for delivery",
        body: `Your order ${order.orderNumber} is out for delivery today.${note ? ` ${note}` : ""}`,
      };
    case "DELIVERED":
      return {
        title: "Order delivered",
        body: `Your order ${order.orderNumber} has been delivered. Thank you for shopping with ShopKart!`,
      };
    case "COMPLETED":
      return {
        title: "Order completed",
        body: `Your order ${order.orderNumber} is complete. We would love to hear your feedback.`,
      };
    case "DELIVERY_FAILED":
      return {
        title: "Delivery attempt failed",
        body: `We could not deliver order ${order.orderNumber}.${note ? ` Reason: ${note}.` : ""} We will contact you to reschedule.`,
      };
    case "RETURNED":
      return {
        title: "Order returned",
        body: `Order ${order.orderNumber} was returned to our warehouse.${note ? ` ${note}` : ""}`,
      };
    default:
      return null;
  }
}

export async function updateOrderStatus(
  id: string,
  input: z.infer<typeof updateOrderStatusSchema>,
  actor: { userId: string },
): Promise<OrderView> {
  const target = input.status as OrderStatus;
  if (target === "CANCELLED") {
    const result = await cancelOrder(
      id,
      { reason: input.note || "Cancelled by store" },
      { userId: actor.userId, isStaff: true },
    );
    return result.order;
  }
  if (WORKFLOW_MANAGED.includes(target)) {
    throw new AppError(
      "This status is managed by the returns and refunds workflow.",
      409,
      "USE_WORKFLOW",
    );
  }

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: true,
      shipments: { include: { rider: true }, orderBy: { createdAt: "asc" } },
      sellerOrders: { select: { id: true, status: true } },
      payments: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  const from = order.status;
  if (from === target) {
    throw new AppError(`Order is already ${orderStatusLabel(target)}.`, 409, "NO_CHANGE");
  }
  if (!canTransition(from, target)) {
    throw new AppError(
      `Cannot change order status from ${orderStatusLabel(from)} to ${orderStatusLabel(target)}.`,
      409,
      "INVALID_TRANSITION",
      { from, to: target, allowed: ORDER_TRANSITIONS[from] },
    );
  }
  if (target === "RETURNED" && from !== "DELIVERY_FAILED") {
    throw new AppError(
      "This status is managed by the returns and refunds workflow.",
      409,
      "USE_WORKFLOW",
    );
  }
  if (
    target === "DELIVERED" &&
    order.paymentMethod !== "CASH_ON_DELIVERY" &&
    order.paymentStatus !== "SUCCESSFUL" &&
    Number(order.grandTotal) > 0
  ) {
    throw new AppError(
      "Payment for this order has not been confirmed yet. Verify the payment before marking the order delivered.",
      409,
      "ORDER_UNPAID",
    );
  }

  let rider: { id: string; fullName: string; isActive: boolean } | null = null;
  if (input.riderId) {
    rider = await prisma.rider.findUnique({
      where: { id: input.riderId },
      select: { id: true, fullName: true, isActive: true },
    });
    if (!rider || !rider.isActive) {
      throw new AppError("Rider not found or inactive", 404, "RIDER_NOT_FOUND");
    }
  }

  const now = new Date();
  const outcome = await prisma.$transaction(
    async (tx) => {
      const data: Prisma.OrderUpdateInput = { status: target };
      const shipmentData: Prisma.ShipmentUpdateInput = {};
      let eventStatus: DeliveryStatus | null = null;
      let eventDescription: string | null = null;
      let cashCollected = false;
      const notes: string[] = [];

      const activeSellerStatuses: OrderStatus[] = [
        "PENDING",
        "AWAITING_PAYMENT",
        "CONFIRMED",
        "PROCESSING",
        "PACKED",
      ];
      switch (target) {
        case "CONFIRMED":
          data.confirmedAt = order.confirmedAt ?? now;
          await tx.sellerOrder.updateMany({
            where: { orderId: order.id, status: { in: ["PENDING", "AWAITING_PAYMENT"] } },
            data: { status: "CONFIRMED" },
          });
          break;
        case "PROCESSING":
          await tx.sellerOrder.updateMany({
            where: { orderId: order.id, status: { in: activeSellerStatuses } },
            data: { status: "PROCESSING" },
          });
          break;
        case "PACKED":
          await tx.sellerOrder.updateMany({
            where: { orderId: order.id, status: { in: activeSellerStatuses } },
            data: { status: "PACKED" },
          });
          break;
        case "DISPATCHED": {
          data.dispatchedAt = now;
          if (rider) data.rider = { connect: { id: rider.id } };
          if (order.shipments.length > 0) {
            shipmentData.status = "DISPATCHED";
            shipmentData.dispatchDate = now;
            if (rider) shipmentData.rider = { connect: { id: rider.id } };
            eventStatus = "DISPATCHED";
            eventDescription = rider
              ? `${rider.fullName} picked up the package for delivery`
              : "Order dispatched";
          }
          await tx.sellerOrder.updateMany({
            where: { orderId: order.id, status: { in: activeSellerStatuses } },
            data: { status: "DISPATCHED", dispatchedAt: now },
          });
          break;
        }
        case "OUT_FOR_DELIVERY":
          if (order.shipments.length > 0) {
            shipmentData.status = "OUT_FOR_DELIVERY";
            eventStatus = "OUT_FOR_DELIVERY";
            eventDescription = input.note || "Order is out for delivery";
          }
          await tx.sellerOrder.updateMany({
            where: {
              orderId: order.id,
              status: { in: [...activeSellerStatuses, "DISPATCHED" as OrderStatus] },
            },
            data: { status: "OUT_FOR_DELIVERY" },
          });
          break;
        case "DELIVERED": {
          data.deliveredAt = now;
          if (order.paymentMethod === "CASH_ON_DELIVERY" && order.paymentStatus !== "SUCCESSFUL") {
            const collector =
              rider?.fullName ??
              order.shipments.find((s) => s.rider)?.rider?.fullName ??
              "Delivery rider";
            await markCodCollected(tx, order, collector, input.cashReceived ?? null);
            data.paymentStatus = "SUCCESSFUL";
            data.amountPaid = order.grandTotal;
            cashCollected = true;
            notes.push(`Cash collected by ${collector}`);
          }
          if (order.shipments.length > 0) {
            shipmentData.status = "DELIVERED";
            shipmentData.deliveredAt = now;
            if (input.note) shipmentData.proofNote = input.note;
            eventStatus = "DELIVERED";
            eventDescription =
              input.note ||
              (cashCollected
                ? `Delivered and cash collected (${Number(order.grandTotal).toLocaleString()} ${order.currency})`
                : "Delivered to recipient");
          }
          await tx.sellerOrder.updateMany({
            where: {
              orderId: order.id,
              status: { notIn: ["CANCELLED", "DELIVERED", "COMPLETED", "RETURNED"] },
            },
            data: { status: "DELIVERED", deliveredAt: now },
          });
          for (const sellerOrder of order.sellerOrders) {
            if (sellerOrder.status !== "CANCELLED") {
              await creditSellerOrderEarning(tx, sellerOrder.id, actor.userId);
            }
          }
          break;
        }
        case "COMPLETED":
          data.completedAt = now;
          await tx.sellerOrder.updateMany({
            where: { orderId: order.id, status: "DELIVERED" },
            data: { status: "COMPLETED", completedAt: now },
          });
          break;
        case "DELIVERY_FAILED":
          if (order.shipments.length > 0) {
            shipmentData.status = "FAILED";
            shipmentData.failureReason = input.note || "Delivery attempt failed";
            shipmentData.attempts = { increment: 1 };
            eventStatus = "FAILED";
            eventDescription = input.note || "Delivery attempt failed";
          }
          await tx.sellerOrder.updateMany({
            where: {
              orderId: order.id,
              status: { notIn: ["CANCELLED", "DELIVERED", "COMPLETED", "RETURNED"] },
            },
            data: { status: "DELIVERY_FAILED" },
          });
          break;
        case "RETURNED": {
          await restoreOrderItemsStock(tx, order.items, {
            reference: order.orderNumber,
            reason: `Order ${order.orderNumber} returned to sender`,
            actorId: actor.userId,
            movementType: "RETURN",
          });
          if (order.shipments.length > 0) {
            shipmentData.status = "RETURNED";
            eventStatus = "RETURNED";
            eventDescription = input.note || "Returned to sender";
          }
          await tx.sellerOrder.updateMany({
            where: {
              orderId: order.id,
              status: { notIn: ["CANCELLED", "COMPLETED"] },
            },
            data: { status: "RETURNED" },
          });
          break;
        }
        default:
          break;
      }

      await tx.order.update({ where: { id: order.id }, data });
      if (order.shipments.length > 0 && returnHasKeys(shipmentData)) {
        for (const shipment of order.shipments) {
          await tx.shipment.update({ where: { id: shipment.id }, data: shipmentData });
          if (eventStatus) {
            await tx.deliveryEvent.create({
              data: {
                shipmentId: shipment.id,
                status: eventStatus,
                description: eventDescription || orderStatusLabel(target),
                createdById: actor.userId,
              },
            });
          }
        }
      }
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: from,
          toStatus: target,
          note: [input.note, ...notes].filter(Boolean).join(" — ") || null,
          changedById: actor.userId,
        },
      });
      return { cashCollected };
    },
    { timeout: 15000 },
  );
  if (target === "RETURNED") {
    invalidateCatalogCache(["catalog", "products"]);
  }

  await writeAudit({
    userId: actor.userId,
    action: "order_status_updated",
    entityType: "Order",
    entityId: order.id,
    metadata: {
      orderNumber: order.orderNumber,
      from,
      to: target,
      cashCollected: outcome.cashCollected,
    },
  });
  if (input.notifyCustomer !== false) {
    const message = statusNotification(target, { orderNumber: order.orderNumber }, input.note);
    if (message) {
      await notify({
        userId: order.userId,
        email: order.email,
        phone: order.phone,
        isRegistered: Boolean(order.userId),
        category: "orderUpdates",
        type: `ORDER_${target}`,
        title: message.title,
        body: message.body,
        data: { orderId: order.id, orderNumber: order.orderNumber },
      });
    }
  }
  const fresh = await prisma.order.findUniqueOrThrow({
    where: { id: order.id },
    include: orderInclude,
  });
  return toOrderView(fresh);
}

function returnHasKeys(value: object): boolean {
  return Object.keys(value).length > 0;
}

// ---------------------------------------------------------------- Reorder / cancellation requests / payment expiry

export async function reorderOrder(
  idOrNumber: string,
  owner: CartOwner,
  actor: { userId?: string | null; guestEmail?: string | null },
) {
  const order = await findOrderByIdOrNumber(idOrNumber);
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  const owns = actor.userId
    ? order.userId === actor.userId
    : Boolean(
        actor.guestEmail &&
          order.isGuest &&
          order.email.toLowerCase() === actor.guestEmail.toLowerCase(),
      );
  if (!owns) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

  const added: string[] = [];
  const skipped: Array<{ productName: string; reason: string }> = [];
  for (const item of order.items) {
    if (!item.variantId) {
      skipped.push({ productName: item.productName, reason: "Item is no longer sold separately" });
      continue;
    }
    try {
      await addItem(owner, item.variantId, item.quantity);
      added.push(item.productName);
    } catch (error) {
      skipped.push({
        productName: item.productName,
        reason: error instanceof AppError ? error.message : "Could not add to cart",
      });
    }
  }
  return {
    addedCount: added.length,
    added,
    skipped,
    message:
      added.length > 0
        ? `${added.length} item${added.length === 1 ? "" : "s"} added to your cart.`
        : "None of the items from this order could be added to your cart.",
  };
}

export const cancellationRequestSchema = z.object({
  reason: z.string().trim().min(3, "Tell us why you want to cancel").max(300),
});

export async function requestOrderCancellation(
  idOrNumber: string,
  input: z.infer<typeof cancellationRequestSchema>,
  actor: { userId?: string | null; guestEmail?: string | null },
) {
  const order = await findOrderByIdOrNumber(idOrNumber);
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  const owns = actor.userId
    ? order.userId === actor.userId
    : Boolean(
        actor.guestEmail &&
          order.isGuest &&
          order.email.toLowerCase() === actor.guestEmail.toLowerCase(),
      );
  if (!owns) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  if (!["CONFIRMED", "PROCESSING", "PACKED"].includes(order.status)) {
    throw new AppError(
      "This order can no longer be cancelled online. Please contact support for help.",
      409,
      "ORDER_NOT_CANCELLABLE",
    );
  }
  if (order.cancellationRequestStatus === "REQUESTED") {
    throw new AppError(
      "A cancellation request is already awaiting review for this order.",
      409,
      "CANCELLATION_ALREADY_REQUESTED",
    );
  }
  const updated = await prisma.order.update({
    where: { id: order.id },
    data: {
      cancellationRequestedAt: new Date(),
      cancellationRequestReason: input.reason,
      cancellationRequestStatus: "REQUESTED",
      cancellationDecisionNote: null,
    },
    include: orderInclude,
  });
  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "order_cancellation_requested",
    entityType: "Order",
    entityId: order.id,
    metadata: { orderNumber: order.orderNumber, reason: input.reason },
  });
  await notifyAdmins({
    category: "orderUpdates",
    type: "CANCELLATION_REQUESTED",
    title: "Cancellation request pending review",
    body: `${order.customerName} requested cancellation of order ${order.orderNumber}: ${input.reason}`,
    data: { orderId: order.id, orderNumber: order.orderNumber },
  });
  return toOrderView(updated, { includePaymentInstructions: true });
}

export async function decideOrderCancellation(
  orderId: string,
  action: "APPROVE" | "REJECT",
  note: string | null | undefined,
  actorId: string,
) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      email: true,
      phone: true,
      status: true,
      cancellationRequestStatus: true,
      cancellationRequestReason: true,
    },
  });
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  if (order.cancellationRequestStatus !== "REQUESTED") {
    throw new AppError("This order has no pending cancellation request", 409, "NO_CANCELLATION_REQUEST");
  }
  if (action === "APPROVE") {
    await cancelOrder(
      order.id,
      { reason: order.cancellationRequestReason || "Cancellation approved by store" },
      { userId: actorId, isStaff: true },
    );
    await prisma.order.update({
      where: { id: order.id },
      data: {
        cancellationRequestStatus: "APPROVED",
        cancellationDecisionNote: note || null,
      },
    });
  } else {
    await prisma.order.update({
      where: { id: order.id },
      data: {
        cancellationRequestStatus: "REJECTED",
        cancellationDecisionNote: note || null,
      },
    });
    await notify({
      userId: order.userId,
      email: order.email,
      phone: order.phone,
      isRegistered: Boolean(order.userId),
      category: "orderUpdates",
      type: "CANCELLATION_REJECTED",
      title: "Cancellation request declined",
      body: `We could not cancel order ${order.orderNumber} because it is already being prepared for delivery.${note ? ` Note: ${note}` : ""} Contact support if you need further help.`,
      data: { orderId: order.id, orderNumber: order.orderNumber },
    });
  }
  await writeAudit({
    userId: actorId,
    action: "order_cancellation_decided",
    entityType: "Order",
    entityId: order.id,
    metadata: { orderNumber: order.orderNumber, action, note: note || null },
  });
  return getOrderForAdmin(order.id);
}

let expiryRunning = false;

/** Cancels online-payment orders that were not paid within the configured window and restocks them. */
export async function expireAwaitingPaymentOrders(): Promise<number> {
  if (expiryRunning) return 0;
  expiryRunning = true;
  try {
    const settings = await getSettings();
    const minutes = settings.paymentTimeoutMinutes || 30;
    const cutoff = new Date(Date.now() - minutes * 60 * 1000);
    const stale = await prisma.order.findMany({
      where: {
        status: "AWAITING_PAYMENT",
        paymentStatus: "PENDING",
        placedAt: { lt: cutoff },
      },
      select: { id: true, orderNumber: true },
      take: 50,
    });
    let expired = 0;
    for (const order of stale) {
      try {
        await cancelOrder(
          order.id,
          { reason: `Payment was not completed within ${minutes} minutes; order expired` },
          { isStaff: true },
        );
        await writeAudit({
          action: "order_payment_expired",
          entityType: "Order",
          entityId: order.id,
          metadata: { orderNumber: order.orderNumber, minutes },
        });
        expired += 1;
      } catch {
        // Another request may have processed the order concurrently.
      }
    }
    return expired;
  } finally {
    expiryRunning = false;
  }
}
