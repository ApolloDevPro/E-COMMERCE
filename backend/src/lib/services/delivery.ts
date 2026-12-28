import { z } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { deliveryStatusLabel, generateDeliveryProofCode, hashDeliveryProofCode } from "@/lib/delivery";
import { notify } from "@/lib/services/notifications";
import { cancelOrder, updateOrderStatus } from "@/lib/services/orders";
import { roundMoney } from "@/lib/pricing";
import {
  creditSellerOrderEarning,
  restoreOrderItemsStock,
  syncMasterOrderStatus,
} from "@/lib/services/seller-finance";

// ---------------------------------------------------------------- Delivery methods

const feeField = z
  .union([z.coerce.number().nonnegative(), z.null()])
  .optional()
  .nullable();

export const deliveryMethodSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]+/g, "_")),
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(500).optional().nullable().or(z.literal("")),
    baseFee: z.coerce.number().nonnegative(),
    perKgFee: feeField,
    freeThreshold: feeField,
    estimatedMinDays: z.coerce.number().int().min(0).max(60),
    estimatedMaxDays: z.coerce.number().int().min(0).max(90),
    isActive: z.boolean().optional().default(true),
    sortOrder: z.coerce.number().int().optional().default(0),
  })
  .refine((v) => v.estimatedMaxDays >= v.estimatedMinDays, {
    message: "Maximum days must be greater than or equal to minimum days",
    path: ["estimatedMaxDays"],
  });

export const deliveryMethodUpdateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]+/g, "_"))
    .optional(),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  baseFee: z.coerce.number().nonnegative().optional(),
  perKgFee: feeField,
  freeThreshold: feeField,
  estimatedMinDays: z.coerce.number().int().min(0).max(60).optional(),
  estimatedMaxDays: z.coerce.number().int().min(0).max(90).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
});

function toMethodView(m: Prisma.DeliveryMethodGetPayload<object>) {
  return {
    id: m.id,
    code: m.code,
    name: m.name,
    description: m.description,
    baseFee: Number(m.baseFee),
    perKgFee: m.perKgFee !== null ? Number(m.perKgFee) : null,
    freeThreshold: m.freeThreshold !== null ? Number(m.freeThreshold) : null,
    estimatedMinDays: m.estimatedMinDays,
    estimatedMaxDays: m.estimatedMaxDays,
    isActive: m.isActive,
    sortOrder: m.sortOrder,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

export async function listDeliveryMethodsAdmin() {
  const methods = await prisma.deliveryMethod.findMany({
    orderBy: [{ sortOrder: "asc" }, { baseFee: "asc" }],
    include: { _count: { select: { orders: true } } },
  });
  return methods.map((m) => ({ ...toMethodView(m), orderCount: m._count.orders }));
}

export async function createDeliveryMethod(
  input: z.infer<typeof deliveryMethodSchema>,
  userId?: string,
) {
  try {
    const method = await prisma.deliveryMethod.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description || null,
        baseFee: input.baseFee,
        perKgFee: input.perKgFee ?? null,
        freeThreshold: input.freeThreshold ?? null,
        estimatedMinDays: input.estimatedMinDays,
        estimatedMaxDays: input.estimatedMaxDays,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
    });
    await writeAudit({
      userId,
      action: "delivery_method_created",
      entityType: "DeliveryMethod",
      entityId: method.id,
      metadata: { code: method.code },
    });
    return toMethodView(method);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("A delivery method with this code already exists", 409, "CODE_TAKEN");
    }
    throw error;
  }
}

export async function updateDeliveryMethod(
  id: string,
  input: z.infer<typeof deliveryMethodUpdateSchema>,
  userId?: string,
) {
  const existing = await prisma.deliveryMethod.findUnique({ where: { id } });
  if (!existing) throw new AppError("Delivery method not found", 404, "DELIVERY_METHOD_NOT_FOUND");
  const minDays = input.estimatedMinDays ?? existing.estimatedMinDays;
  const maxDays = input.estimatedMaxDays ?? existing.estimatedMaxDays;
  if (maxDays < minDays) {
    throw new AppError(
      "Maximum days must be greater than or equal to minimum days",
      422,
      "INVALID_WINDOW",
    );
  }
  const data: Prisma.DeliveryMethodUpdateInput = {};
  if (input.code !== undefined) data.code = input.code;
  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description || null;
  if (input.baseFee !== undefined) data.baseFee = input.baseFee;
  if (input.perKgFee !== undefined) data.perKgFee = input.perKgFee ?? null;
  if (input.freeThreshold !== undefined) data.freeThreshold = input.freeThreshold ?? null;
  if (input.estimatedMinDays !== undefined) data.estimatedMinDays = input.estimatedMinDays;
  if (input.estimatedMaxDays !== undefined) data.estimatedMaxDays = input.estimatedMaxDays;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
  try {
    const method = await prisma.deliveryMethod.update({ where: { id }, data });
    await writeAudit({
      userId,
      action: "delivery_method_updated",
      entityType: "DeliveryMethod",
      entityId: id,
      metadata: { code: method.code },
    });
    return toMethodView(method);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("A delivery method with this code already exists", 409, "CODE_TAKEN");
    }
    throw error;
  }
}

export async function deleteDeliveryMethod(id: string, userId?: string) {
  const existing = await prisma.deliveryMethod.findUnique({ where: { id } });
  if (!existing) throw new AppError("Delivery method not found", 404, "DELIVERY_METHOD_NOT_FOUND");
  await prisma.deliveryMethod.delete({ where: { id } });
  await writeAudit({
    userId,
    action: "delivery_method_deleted",
    entityType: "DeliveryMethod",
    entityId: id,
    metadata: { code: existing.code },
  });
  return { deleted: true, id };
}

// ---------------------------------------------------------------- Delivery zones

export const deliveryZoneSchema = z.object({
  name: z.string().trim().min(2).max(120),
  districts: z
    .array(z.string().trim().min(2).max(120))
    .min(1, "Add at least one district")
    .max(200),
  feeOverride: feeField,
  isActive: z.boolean().optional().default(true),
});

export const deliveryZoneUpdateSchema = deliveryZoneSchema.partial();

function toZoneView(z: Prisma.DeliveryZoneGetPayload<object>) {
  return {
    id: z.id,
    name: z.name,
    districts: z.districts,
    feeOverride: z.feeOverride !== null ? Number(z.feeOverride) : null,
    isActive: z.isActive,
    createdAt: z.createdAt,
    updatedAt: z.updatedAt,
  };
}

export async function listDeliveryZonesAdmin() {
  const zones = await prisma.deliveryZone.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { orders: true } } },
  });
  return zones.map((z) => ({ ...toZoneView(z), orderCount: z._count.orders }));
}

export async function createDeliveryZone(input: z.infer<typeof deliveryZoneSchema>, userId?: string) {
  const districts = Array.from(
    new Set(input.districts.map((d) => d.trim()).filter(Boolean)),
  );
  try {
    const zone = await prisma.deliveryZone.create({
      data: {
        name: input.name,
        districts,
        feeOverride: input.feeOverride ?? null,
        isActive: input.isActive,
      },
    });
    await writeAudit({
      userId,
      action: "delivery_zone_created",
      entityType: "DeliveryZone",
      entityId: zone.id,
      metadata: { name: zone.name },
    });
    return toZoneView(zone);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("A delivery zone with this name already exists", 409, "NAME_TAKEN");
    }
    throw error;
  }
}

export async function updateDeliveryZone(
  id: string,
  input: z.infer<typeof deliveryZoneUpdateSchema>,
  userId?: string,
) {
  const existing = await prisma.deliveryZone.findUnique({ where: { id } });
  if (!existing) throw new AppError("Delivery zone not found", 404, "DELIVERY_ZONE_NOT_FOUND");
  const data: Prisma.DeliveryZoneUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.districts !== undefined) {
    data.districts = Array.from(new Set(input.districts.map((d) => d.trim()).filter(Boolean)));
  }
  if (input.feeOverride !== undefined) data.feeOverride = input.feeOverride ?? null;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  try {
    const zone = await prisma.deliveryZone.update({ where: { id }, data });
    await writeAudit({
      userId,
      action: "delivery_zone_updated",
      entityType: "DeliveryZone",
      entityId: id,
      metadata: { name: zone.name },
    });
    return toZoneView(zone);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("A delivery zone with this name already exists", 409, "NAME_TAKEN");
    }
    throw error;
  }
}

export async function deleteDeliveryZone(id: string, userId?: string) {
  const existing = await prisma.deliveryZone.findUnique({ where: { id } });
  if (!existing) throw new AppError("Delivery zone not found", 404, "DELIVERY_ZONE_NOT_FOUND");
  await prisma.deliveryZone.delete({ where: { id } });
  await writeAudit({
    userId,
    action: "delivery_zone_deleted",
    entityType: "DeliveryZone",
    entityId: id,
    metadata: { name: existing.name },
  });
  return { deleted: true, id };
}

// ---------------------------------------------------------------- Riders

export const riderSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(30),
  userId: z.string().trim().optional().nullable().or(z.literal("")),
  vehicleType: z.string().trim().max(60).optional().nullable().or(z.literal("")),
  vehiclePlate: z.string().trim().max(30).optional().nullable().or(z.literal("")),
  zone: z.string().trim().max(120).optional().nullable().or(z.literal("")),
  isActive: z.boolean().optional().default(true),
});

export const riderUpdateSchema = riderSchema.partial();

const riderSelect = {
  id: true,
  userId: true,
  fullName: true,
  phone: true,
  vehicleType: true,
  vehiclePlate: true,
  zone: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { shipments: true, orders: true } },
} satisfies Prisma.RiderSelect;

type RiderRecord = Prisma.RiderGetPayload<{ select: typeof riderSelect }>;

function toRiderView(r: RiderRecord) {
  return {
    id: r.id,
    userId: r.userId,
    fullName: r.fullName,
    phone: r.phone,
    vehicleType: r.vehicleType,
    vehiclePlate: r.vehiclePlate,
    zone: r.zone,
    isActive: r.isActive,
    shipmentCount: r._count.shipments,
    orderCount: r._count.orders,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export async function listRidersAdmin(options: { activeOnly?: boolean } = {}) {
  const riders = await prisma.rider.findMany({
    where: options.activeOnly ? { isActive: true } : undefined,
    orderBy: [{ isActive: "desc" }, { fullName: "asc" }],
    select: riderSelect,
  });
  return riders.map(toRiderView);
}

export async function createRider(input: z.infer<typeof riderSchema>, actorId?: string) {
  try {
    const rider = await prisma.rider.create({
      data: {
        fullName: input.fullName,
        phone: input.phone,
        userId: input.userId || null,
        vehicleType: input.vehicleType || null,
        vehiclePlate: input.vehiclePlate || null,
        zone: input.zone || null,
        isActive: input.isActive,
      },
      select: riderSelect,
    });
    await writeAudit({
      userId: actorId,
      action: "rider_created",
      entityType: "Rider",
      entityId: rider.id,
      metadata: { fullName: rider.fullName },
    });
    return toRiderView(rider);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("This user account is already linked to another rider", 409, "USER_TAKEN");
    }
    throw error;
  }
}

export async function updateRider(
  id: string,
  input: z.infer<typeof riderUpdateSchema>,
  actorId?: string,
) {
  const existing = await prisma.rider.findUnique({ where: { id } });
  if (!existing) throw new AppError("Rider not found", 404, "RIDER_NOT_FOUND");
  const data: Prisma.RiderUpdateInput = {};
  if (input.fullName !== undefined) data.fullName = input.fullName;
  if (input.phone !== undefined) data.phone = input.phone;
  if (input.userId !== undefined) data.userId = input.userId || null;
  if (input.vehicleType !== undefined) data.vehicleType = input.vehicleType || null;
  if (input.vehiclePlate !== undefined) data.vehiclePlate = input.vehiclePlate || null;
  if (input.zone !== undefined) data.zone = input.zone || null;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  try {
    const rider = await prisma.rider.update({ where: { id }, data, select: riderSelect });
    await writeAudit({
      userId: actorId,
      action: "rider_updated",
      entityType: "Rider",
      entityId: id,
      metadata: { fullName: rider.fullName, isActive: rider.isActive },
    });
    return toRiderView(rider);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("This user account is already linked to another rider", 409, "USER_TAKEN");
    }
    throw error;
  }
}

// ---------------------------------------------------------------- Shipments

const shipmentInclude = {
  order: {
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      email: true,
      phone: true,
      status: true,
      paymentMethod: true,
      paymentStatus: true,
      currency: true,
      grandTotal: true,
      amountPaid: true,
      placedAt: true,
      shippingAddress: true,
      deliveryInstructions: true,
      userId: true,
      isGuest: true,
    },
  },
  rider: { select: { id: true, fullName: true, phone: true, vehicleType: true, vehiclePlate: true } },
  sellerOrder: {
    select: {
      id: true,
      code: true,
      status: true,
      subtotal: true,
      grandTotal: true,
      currency: true,
      handoverMethod: true,
      handedOverAt: true,
      seller: { select: { id: true, businessName: true, slug: true } },
    },
  },
  events: { orderBy: { createdAt: "desc" } },
} satisfies Prisma.ShipmentInclude;

type ShipmentWithRelations = Prisma.ShipmentGetPayload<{ include: typeof shipmentInclude }>;

export type ShipmentView = ReturnType<typeof toShipmentView>;

function toShipmentView(s: ShipmentWithRelations) {
  return {
    id: s.id,
    orderId: s.orderId,
    sellerOrderId: s.sellerOrderId,
    sellerOrder: s.sellerOrder
      ? {
          id: s.sellerOrder.id,
          code: s.sellerOrder.code,
          status: s.sellerOrder.status,
          subtotal: Number(s.sellerOrder.subtotal),
          grandTotal: Number(s.sellerOrder.grandTotal),
          currency: s.sellerOrder.currency,
          handoverMethod: s.sellerOrder.handoverMethod,
          handedOverAt: s.sellerOrder.handedOverAt,
          seller: s.sellerOrder.seller,
        }
      : null,
    orderNumber: s.order.orderNumber,
    trackingNumber: s.trackingNumber,
    status: s.status,
    statusLabel: deliveryStatusLabel(s.status),
    orderStatus: s.order.status,
    methodName: s.methodName,
    zoneName: s.zoneName,
    recipientName: s.recipientName,
    destination: s.destination,
    attempts: s.attempts,
    maxAttempts: s.maxAttempts,
    failureReason: s.failureReason,
    dispatchDate: s.dispatchDate,
    estimatedDeliveryAt: s.estimatedDeliveryAt,
    deliveredAt: s.deliveredAt,
    proofNote: s.proofNote,
    proofPhotoUrl: s.proofPhotoUrl,
    proofSignature: s.proofSignature,
    hasProofCode: Boolean(s.proofCode),
    codCollected: s.codCollected !== null ? Number(s.codCollected) : null,
    codHandoverAt: s.codHandoverAt,
    codHandoverById: s.codHandoverById,
    codShortfall: s.codShortfall !== null ? Number(s.codShortfall) : null,
    codShortfallNote: s.codShortfallNote,
    createdAt: s.createdAt,
    rider: s.rider,
    order: {
      id: s.order.id,
      orderNumber: s.order.orderNumber,
      customerName: s.order.customerName,
      email: s.order.email,
      phone: s.order.phone,
      status: s.order.status,
      paymentMethod: s.order.paymentMethod,
      paymentStatus: s.order.paymentStatus,
      currency: s.order.currency,
      grandTotal: Number(s.order.grandTotal),
      amountPaid: Number(s.order.amountPaid),
      placedAt: s.order.placedAt,
      shippingAddress: s.order.shippingAddress,
      deliveryInstructions: s.order.deliveryInstructions,
    },
    events: s.events.map((e) => ({
      id: e.id,
      status: e.status,
      statusLabel: deliveryStatusLabel(e.status),
      description: e.description,
      location: e.location,
      createdAt: e.createdAt,
    })),
  };
}

export const shipmentQuerySchema = z.object({
  status: z
    .enum([
      "PENDING",
      "ASSIGNED",
      "DISPATCHED",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "FAILED",
      "RETURNED",
      "CANCELLED",
    ])
    .optional(),
  riderId: z.string().trim().optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function listShipments(input: z.infer<typeof shipmentQuerySchema>) {
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 20;
  const where: Prisma.ShipmentWhereInput = {};
  if (input.status) where.status = input.status;
  if (input.riderId) where.riderId = input.riderId;
  if (input.search) {
    where.OR = [
      { trackingNumber: { contains: input.search, mode: "insensitive" } },
      { recipientName: { contains: input.search, mode: "insensitive" } },
      { order: { orderNumber: { contains: input.search, mode: "insensitive" } } },
      { order: { customerName: { contains: input.search, mode: "insensitive" } } },
      { order: { phone: { contains: input.search, mode: "insensitive" } } },
    ];
  }
  const [shipments, total] = await Promise.all([
    prisma.shipment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: shipmentInclude,
    }),
    prisma.shipment.count({ where }),
  ]);
  return {
    items: shipments.map(toShipmentView),
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  };
}

export async function getShipment(id: string) {
  const shipment = await prisma.shipment.findUnique({ where: { id }, include: shipmentInclude });
  if (!shipment) throw new AppError("Shipment not found", 404, "SHIPMENT_NOT_FOUND");
  return toShipmentView(shipment);
}

export const assignRiderSchema = z.object({
  riderId: z.string().trim().min(1).nullable(),
});

export async function assignShipmentRider(
  shipmentId: string,
  input: z.infer<typeof assignRiderSchema>,
  actor: { userId: string },
) {
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: shipmentInclude,
  });
  if (!shipment) throw new AppError("Shipment not found", 404, "SHIPMENT_NOT_FOUND");
  if (!["PENDING", "ASSIGNED", "FAILED"].includes(shipment.status)) {
    throw new AppError(
      `A rider cannot be changed once the shipment is ${deliveryStatusLabel(shipment.status).toLowerCase()}.`,
      409,
      "SHIPMENT_LOCKED",
    );
  }
  let rider: { id: string; fullName: string; isActive: boolean; userId: string | null } | null =
    null;
  if (input.riderId) {
    rider = await prisma.rider.findUnique({
      where: { id: input.riderId },
      select: { id: true, fullName: true, isActive: true, userId: true },
    });
    if (!rider || !rider.isActive) {
      throw new AppError("Rider not found or inactive", 404, "RIDER_NOT_FOUND");
    }
  }
  const updated = await prisma.$transaction(async (tx) => {
    const updatedShipment = await tx.shipment.update({
      where: { id: shipmentId },
      data: {
        riderId: rider?.id ?? null,
        status: rider ? (shipment.status === "PENDING" ? "ASSIGNED" : shipment.status) : "PENDING",
      },
    });
    await tx.order.update({
      where: { id: shipment.orderId },
      data: { riderId: rider?.id ?? null },
    });
    await tx.deliveryEvent.create({
      data: {
        shipmentId,
        status: rider ? "ASSIGNED" : "PENDING",
        description: rider
          ? `Assigned to rider ${rider.fullName}`
          : "Rider unassigned; awaiting assignment",
        createdById: actor.userId,
      },
    });
    return tx.shipment.findUniqueOrThrow({ where: { id: updatedShipment.id }, include: shipmentInclude });
  });
  await writeAudit({
    userId: actor.userId,
    action: rider ? "shipment_assigned" : "shipment_unassigned",
    entityType: "Shipment",
    entityId: shipmentId,
    metadata: { orderNumber: shipment.order.orderNumber, riderId: rider?.id ?? null },
  });
  if (rider?.userId) {
    await notify({
      userId: rider.userId,
      category: "orderUpdates",
      type: "DELIVERY_ASSIGNED",
      title: "New delivery assigned",
      body: `You have been assigned delivery ${shipment.trackingNumber} for order ${shipment.order.orderNumber} (${shipment.order.customerName}).`,
      data: { shipmentId, orderId: shipment.orderId },
    });
  }
  return toShipmentView(updated);
}

export const shipmentStatusSchema = z.object({
  status: z.enum([
    "DISPATCHED",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "FAILED",
    "RETURNED",
    "CANCELLED",
  ]),
  note: z.string().trim().max(500).optional().nullable(),
  cashReceived: z.coerce.number().nonnegative().optional().nullable(),
  riderId: z.string().trim().optional().nullable(),
  location: z.string().trim().max(160).optional().nullable(),
});

async function applySellerShipmentStatus(
  shipmentId: string,
  shipment: {
    id: string;
    orderId: string;
    sellerOrderId: string;
    status: string;
    trackingNumber: string;
  },
  input: z.infer<typeof shipmentStatusSchema>,
  actor: { userId: string },
) {
  if (["DELIVERED", "RETURNED", "CANCELLED"].includes(shipment.status)) {
    throw new AppError(
      `This parcel is already ${deliveryStatusLabel(shipment.status as never).toLowerCase()}.`,
      409,
      "SHIPMENT_LOCKED",
    );
  }
  if (input.status === "CANCELLED") {
    throw new AppError(
      "Seller parcels cannot be cancelled from shipments. Cancel the seller sub-order instead.",
      422,
      "SELLER_PARCEL_CANCEL",
    );
  }
  const statusMap: Record<
    Exclude<(typeof input)["status"], "CANCELLED">,
    "DISPATCHED" | "OUT_FOR_DELIVERY" | "DELIVERED" | "DELIVERY_FAILED" | "RETURNED"
  > = {
    DISPATCHED: "DISPATCHED",
    OUT_FOR_DELIVERY: "OUT_FOR_DELIVERY",
    DELIVERED: "DELIVERED",
    FAILED: "DELIVERY_FAILED",
    RETURNED: "RETURNED",
  };
  const target = statusMap[input.status];
  const sellerOrder = await prisma.sellerOrder.findUnique({
    where: { id: shipment.sellerOrderId },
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
          currency: true,
        },
      },
    },
  });
  if (!sellerOrder) throw new AppError("Seller order not found", 404, "SELLER_ORDER_NOT_FOUND");
  if (sellerOrder.status === "CANCELLED") {
    throw new AppError("This seller sub-order was cancelled.", 409, "SELLER_ORDER_CANCELLED");
  }
  if (
    input.status === "DELIVERED" &&
    sellerOrder.order.paymentMethod !== "CASH_ON_DELIVERY" &&
    sellerOrder.order.paymentStatus !== "SUCCESSFUL" &&
    Number(sellerOrder.order.grandTotal) > 0
  ) {
    throw new AppError(
      "Payment for this order has not been confirmed yet. Verify the payment before marking the parcel delivered.",
      409,
      "ORDER_UNPAID",
    );
  }

  const now = new Date();
  await prisma.$transaction(
    async (tx) => {
      const shipmentData: Prisma.ShipmentUpdateInput = { status: input.status };
      const sellerData: Prisma.SellerOrderUpdateInput = { status: target };
      if (input.status === "DISPATCHED") {
        shipmentData.dispatchDate = now;
        sellerData.dispatchedAt = now;
        if (input.riderId) shipmentData.rider = { connect: { id: input.riderId } };
      }
      if (input.status === "DELIVERED") {
        shipmentData.deliveredAt = now;
        sellerData.deliveredAt = now;
        if (input.note) shipmentData.proofNote = input.note;
      }
      if (input.status === "FAILED") {
        shipmentData.failureReason = input.note || "Delivery attempt failed";
        shipmentData.attempts = { increment: 1 };
      }
      if (input.status === "RETURNED") {
        shipmentData.failureReason = input.note || "Returned to sender";
        await restoreOrderItemsStock(tx, sellerOrder.items, {
          reference: sellerOrder.code,
          reason: `Seller parcel ${sellerOrder.code} returned to sender`,
          actorId: actor.userId,
          movementType: "RETURN",
        });
      }

      const order = await tx.order.findUniqueOrThrow({
        where: { id: shipment.orderId },
        select: {
          id: true,
          paymentMethod: true,
          paymentStatus: true,
          grandTotal: true,
          amountPaid: true,
        },
      });
      if (input.status === "DELIVERED" && order.paymentMethod === "CASH_ON_DELIVERY") {
        const due = Number(sellerOrder.grandTotal);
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

      await tx.shipment.update({ where: { id: shipmentId }, data: shipmentData });
      await tx.sellerOrder.update({ where: { id: sellerOrder.id }, data: sellerData });
      await tx.deliveryEvent.create({
        data: {
          shipmentId,
          status: input.status,
          description: input.note || `${deliveryStatusLabel(input.status)} (${sellerOrder.code})`,
          location: input.location ?? null,
          createdById: actor.userId,
        },
      });
      if (input.status === "DELIVERED") {
        await creditSellerOrderEarning(tx, sellerOrder.id, actor.userId);
      }
      await syncMasterOrderStatus(tx, shipment.orderId, actor.userId);
    },
    { timeout: 15000 },
  );
  await writeAudit({
    userId: actor.userId,
    action: "seller_shipment_status_updated",
    entityType: "SellerOrder",
    entityId: sellerOrder.id,
    metadata: {
      orderNumber: sellerOrder.order.orderNumber,
      parcel: sellerOrder.code,
      status: input.status,
    },
  });
}

export async function updateShipmentStatus(
  shipmentId: string,
  input: z.infer<typeof shipmentStatusSchema>,
  actor: { userId: string },
) {
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: { order: { select: { id: true, status: true, orderNumber: true } } },
  });
  if (!shipment) throw new AppError("Shipment not found", 404, "SHIPMENT_NOT_FOUND");
  const orderId = shipment.orderId;

  if (shipment.sellerOrderId) {
    await applySellerShipmentStatus(
      shipmentId,
      {
        id: shipment.id,
        orderId: shipment.orderId,
        sellerOrderId: shipment.sellerOrderId,
        status: shipment.status,
        trackingNumber: shipment.trackingNumber,
      },
      input,
      actor,
    );
  } else if (input.status === "CANCELLED") {
    await cancelOrder(orderId, { reason: input.note || "Delivery cancelled" }, { userId: actor.userId, isStaff: true });
  } else {
    const orderTarget: Record<
      Exclude<(typeof input)["status"], "CANCELLED">,
      "DISPATCHED" | "OUT_FOR_DELIVERY" | "DELIVERED" | "DELIVERY_FAILED" | "RETURNED"
    > = {
      DISPATCHED: "DISPATCHED",
      OUT_FOR_DELIVERY: "OUT_FOR_DELIVERY",
      DELIVERED: "DELIVERED",
      FAILED: "DELIVERY_FAILED",
      RETURNED: "RETURNED",
    };
    const target = orderTarget[input.status];
    if (target === "RETURNED" && shipment.order.status === "OUT_FOR_DELIVERY") {
      await updateOrderStatus(
        orderId,
        {
          status: "DELIVERY_FAILED",
          note: input.note || "Delivery failed; returning to sender",
          notifyCustomer: false,
        },
        { userId: actor.userId },
      );
    }
    await updateOrderStatus(
      orderId,
      {
        status: target,
        note: input.note || null,
        riderId: input.riderId || null,
        cashReceived: input.cashReceived ?? null,
        notifyCustomer: true,
      },
      { userId: actor.userId },
    );
  }

  const fresh = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: { events: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (input.location && fresh?.events[0] && input.status !== "CANCELLED") {
    await prisma.deliveryEvent.update({
      where: { id: fresh.events[0].id },
      data: { location: input.location },
    });
  }

  if (input.status === "OUT_FOR_DELIVERY") {
    const current = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      select: {
        proofCode: true,
        order: { select: { orderNumber: true, userId: true, email: true, phone: true, customerName: true } },
      },
    });
    if (current && !current.proofCode) {
      const code = generateDeliveryProofCode();
      await prisma.shipment.update({
        where: { id: shipmentId },
        data: { proofCode: hashDeliveryProofCode(code) },
      });
      await notify({
        userId: current.order.userId,
        email: current.order.email,
        phone: current.order.phone,
        category: "orderUpdates",
        type: "DELIVERY_PROOF_CODE",
        title: "Delivery verification code",
        body: `Share this code with the delivery rider only when you receive order ${current.order.orderNumber}: ${code}. Do not share it before your items arrive.`,
        data: { orderNumber: current.order.orderNumber },
      });
    }
  }

  if (input.status === "FAILED") {
    const after = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      select: { attempts: true, maxAttempts: true, status: true },
    });
    if (after && after.status === "FAILED" && after.attempts >= (after.maxAttempts || 3)) {
      return updateShipmentStatus(
        shipmentId,
        {
          status: "RETURNED",
          note: `Maximum delivery attempts (${after.maxAttempts || 3}) reached; parcel returning to store`,
          riderId: input.riderId,
        },
        actor,
      );
    }
  }
  return getShipment(shipmentId);
}

export const codHandoverSchema = z.object({
  amountHanded: z.coerce.number().nonnegative(),
  note: z.string().trim().max(500).optional().nullable(),
});

export async function handoverCod(
  shipmentId: string,
  input: z.infer<typeof codHandoverSchema>,
  actorId: string,
) {
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    select: {
      id: true,
      trackingNumber: true,
      status: true,
      codCollected: true,
      codHandoverAt: true,
      sellerOrderId: true,
      sellerOrder: { select: { code: true, grandTotal: true } },
      order: { select: { id: true, orderNumber: true, paymentMethod: true, grandTotal: true, currency: true } },
    },
  });
  if (!shipment) throw new AppError("Shipment not found", 404, "SHIPMENT_NOT_FOUND");
  if (shipment.status !== "DELIVERED") {
    throw new AppError("Cash can only be handed over for delivered shipments", 409, "SHIPMENT_NOT_DELIVERED");
  }
  if (shipment.codHandoverAt) {
    throw new AppError("Cash for this shipment has already been handed over", 409, "COD_ALREADY_HANDED_OVER");
  }
  const expected = shipment.codCollected !== null
    ? Number(shipment.codCollected)
    : shipment.sellerOrder
      ? Number(shipment.sellerOrder.grandTotal)
      : shipment.order.paymentMethod === "CASH_ON_DELIVERY"
        ? Number(shipment.order.grandTotal)
        : 0;
  const handed = Math.round((input.amountHanded + Number.EPSILON) * 100) / 100;
  const shortfall = Math.round(Math.max(0, expected - handed) * 100) / 100;
  const updated = await prisma.shipment.update({
    where: { id: shipmentId },
    data: {
      codHandoverAt: new Date(),
      codHandoverById: actorId,
      codShortfall: shortfall,
      codShortfallNote: input.note || null,
    },
    include: shipmentInclude,
  });
  await writeAudit({
    userId: actorId,
    action: "cod_handover",
    entityType: "Shipment",
    entityId: shipmentId,
    metadata: {
      orderNumber: shipment.order.orderNumber,
      expected,
      handed,
      shortfall,
      note: input.note || null,
    },
  });
  if (shortfall > 0) {
    await notify({
      category: "orderUpdates",
      type: "COD_SHORTFALL",
      title: "COD shortfall recorded",
      body: `Shipment ${shipment.trackingNumber} (order ${shipment.order.orderNumber}) has a cash shortfall of ${shortfall.toFixed(2)} ${shipment.order.currency}. Expected ${expected.toFixed(2)}, received ${handed.toFixed(2)}.${input.note ? ` Note: ${input.note}` : ""}`,
      data: { shipmentId, orderId: shipment.order.id, shortfall },
    });
  }
  return toShipmentView(updated);
}

export async function listActiveRidersForAssignment() {
  const riders = await prisma.rider.findMany({
    where: { isActive: true },
    orderBy: { fullName: "asc" },
    select: { id: true, fullName: true, phone: true, zone: true, vehicleType: true, vehiclePlate: true },
  });
  return riders;
}

