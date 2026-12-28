import { z } from "zod";
import type { DeliveryStatus, Prisma } from "@prisma/client";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { deliveryStatusLabel, verifyDeliveryProofCode } from "@/lib/delivery";
import { getSettings } from "@/lib/services/settings";
import { updateShipmentStatus } from "@/lib/services/delivery";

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
    },
  },
  rider: { select: { id: true, fullName: true, phone: true, vehicleType: true, vehiclePlate: true } },
  sellerOrder: {
    select: {
      code: true,
      grandTotal: true,
      seller: { select: { businessName: true } },
    },
  },
  events: { orderBy: { createdAt: "desc" } },
} satisfies Prisma.ShipmentInclude;

type RiderShipment = Prisma.ShipmentGetPayload<{ include: typeof shipmentInclude }>;

function toRiderShipmentView(s: RiderShipment) {
  return {
    id: s.id,
    orderId: s.orderId,
    sellerOrderId: s.sellerOrderId,
    parcelCode: s.sellerOrder?.code ?? null,
    sellerName: s.sellerOrder?.seller.businessName ?? null,
    orderNumber: s.order.orderNumber,
    trackingNumber: s.trackingNumber,
    status: s.status,
    statusLabel: deliveryStatusLabel(s.status),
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
    requiresProofCode: Boolean(s.proofCode),
    codCollected: s.codCollected !== null ? Number(s.codCollected) : null,
    codDue:
      s.order.paymentMethod === "CASH_ON_DELIVERY" && s.status !== "DELIVERED"
        ? s.sellerOrder
          ? Number(s.sellerOrder.grandTotal)
          : Math.max(0, Number(s.order.grandTotal) - Number(s.order.amountPaid))
        : 0,
    createdAt: s.createdAt,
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

/** Resolves the active Rider record linked to a signed-in user (by userId, then by phone). */
export async function getRiderForUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, phone: true, fullName: true, status: true },
  });
  if (!user || user.status !== "ACTIVE") {
    throw new AppError("Rider profile not found", 403, "RIDER_NOT_FOUND");
  }
  let rider = await prisma.rider.findUnique({ where: { userId } });
  if (!rider && user.phone) {
    const byPhone = await prisma.rider.findFirst({
      where: { phone: user.phone, OR: [{ userId: null }, { userId }] },
    });
    if (byPhone) {
      rider = await prisma.rider.update({
        where: { id: byPhone.id },
        data: { userId },
      });
    }
  }
  if (!rider || !rider.isActive) {
    throw new AppError(
      "Your account is not linked to an active rider profile. Contact the store administrator.",
      403,
      "RIDER_NOT_FOUND",
    );
  }
  return rider;
}

export async function getRiderSummary(userId: string) {
  const rider = await getRiderForUser(userId);
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const [active, deliveredToday, failedToday, codToday, handoverPending] = await Promise.all([
    prisma.shipment.count({
      where: {
        riderId: rider.id,
        status: { in: ["ASSIGNED", "DISPATCHED", "OUT_FOR_DELIVERY", "FAILED"] },
      },
    }),
    prisma.shipment.count({
      where: { riderId: rider.id, status: "DELIVERED", deliveredAt: { gte: startOfDay } },
    }),
    prisma.shipment.count({
      where: {
        riderId: rider.id,
        status: { in: ["FAILED", "RETURNED"] },
        updatedAt: { gte: startOfDay },
      },
    }),
    prisma.shipment.aggregate({
      where: { riderId: rider.id, status: "DELIVERED", deliveredAt: { gte: startOfDay } },
      _sum: { codCollected: true },
    }),
    prisma.shipment.count({
      where: { riderId: rider.id, status: "DELIVERED", codHandoverAt: null, codCollected: { gt: 0 } },
    }),
  ]);
  return {
    rider: {
      id: rider.id,
      fullName: rider.fullName,
      phone: rider.phone,
      vehicleType: rider.vehicleType,
      vehiclePlate: rider.vehiclePlate,
      zone: rider.zone,
    },
    activeCount: active,
    deliveredToday,
    failedToday,
    codCollectedToday: Number(codToday._sum.codCollected ?? 0),
    handoverPending,
  };
}

export async function listRiderShipments(
  userId: string,
  options: { status?: DeliveryStatus; scope?: "active" | "completed" | "all" } = {},
) {
  const rider = await getRiderForUser(userId);
  const where: Prisma.ShipmentWhereInput = { riderId: rider.id };
  if (options.status) where.status = options.status;
  else if (options.scope === "active") {
    where.status = { in: ["ASSIGNED", "DISPATCHED", "OUT_FOR_DELIVERY", "FAILED"] };
  } else if (options.scope === "completed") {
    where.status = { in: ["DELIVERED", "RETURNED", "CANCELLED"] };
  }
  const shipments = await prisma.shipment.findMany({
    where,
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
    include: shipmentInclude,
  });
  return shipments.map(toRiderShipmentView);
}

export async function getRiderShipment(userId: string, shipmentId: string) {
  const rider = await getRiderForUser(userId);
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: shipmentInclude,
  });
  if (!shipment || shipment.riderId !== rider.id) {
    throw new AppError("Shipment not found", 404, "SHIPMENT_NOT_FOUND");
  }
  return toRiderShipmentView(shipment);
}

export const riderShipmentUpdateSchema = z.object({
  status: z.enum(["DISPATCHED", "OUT_FOR_DELIVERY", "DELIVERED", "FAILED"]),
  note: z.string().trim().max(500).optional().nullable(),
  location: z.string().trim().max(160).optional().nullable(),
  cashReceived: z.coerce.number().nonnegative().optional().nullable(),
  proofPhotoUrl: z.string().trim().max(500).optional().nullable(),
  proofSignature: z.string().trim().max(300_000).optional().nullable(),
  proofCode: z.string().trim().max(12).optional().nullable(),
});

export async function updateRiderShipment(
  userId: string,
  shipmentId: string,
  input: z.infer<typeof riderShipmentUpdateSchema>,
) {
  const rider = await getRiderForUser(userId);
  const shipment = await prisma.shipment.findUnique({
    where: { id: shipmentId },
    include: {
      sellerOrder: { select: { code: true, grandTotal: true } },
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentMethod: true,
          grandTotal: true,
          amountPaid: true,
          currency: true,
          userId: true,
          email: true,
          phone: true,
          customerName: true,
        },
      },
    },
  });
  if (!shipment || shipment.riderId !== rider.id) {
    throw new AppError("Shipment not found", 404, "SHIPMENT_NOT_FOUND");
  }
  if (["DELIVERED", "RETURNED", "CANCELLED"].includes(shipment.status)) {
    throw new AppError(
      `This shipment is already ${deliveryStatusLabel(shipment.status).toLowerCase()}.`,
      409,
      "SHIPMENT_LOCKED",
    );
  }
  if (input.status === "DELIVERED" && ["RETURNED", "CANCELLED"].includes(shipment.order.status)) {
    throw new AppError("This order can no longer be delivered.", 409, "ORDER_CLOSED");
  }

  let codCollected: number | null = null;
  const settings = await getSettings();
  if (input.status === "DELIVERED") {
    const proofPhoto = input.proofPhotoUrl?.trim() || null;
    const proofSignature = input.proofSignature?.trim() || null;
    const proofCode = input.proofCode?.trim() || null;
    if (!proofPhoto && !proofSignature && !proofCode) {
      throw new AppError(
        "Proof of delivery is required: capture a photo, collect a signature, or enter the customer's verification code.",
        422,
        "PROOF_REQUIRED",
      );
    }
    if (proofCode) {
      if (!verifyDeliveryProofCode(proofCode, shipment.proofCode)) {
        throw new AppError(
          "The verification code does not match. Ask the customer to check the code sent to them.",
          422,
          "INVALID_PROOF_CODE",
        );
      }
    }
    if (shipment.order.paymentMethod === "CASH_ON_DELIVERY") {
      const due = shipment.sellerOrder
        ? Number(shipment.sellerOrder.grandTotal)
        : Math.max(0, Number(shipment.order.grandTotal) - Number(shipment.order.amountPaid));
      if (input.cashReceived === null || input.cashReceived === undefined) {
        throw new AppError(
          `This is a cash-on-delivery parcel. Enter the cash collected (${due.toFixed(2)} ${shipment.order.currency} due).`,
          422,
          "COD_AMOUNT_REQUIRED",
        );
      }
      codCollected = Math.round((input.cashReceived + Number.EPSILON) * 100) / 100;
    }
  }

  const method = input.status === "DELIVERED"
    ? [
        input.proofPhotoUrl?.trim() ? "photo" : null,
        input.proofSignature?.trim() ? "signature" : null,
        input.proofCode?.trim() ? "verification code" : null,
      ]
        .filter(Boolean)
        .join(" + ")
    : null;

  const updatedView = await updateShipmentStatus(
    shipmentId,
    {
      status: input.status,
      note:
        input.status === "DELIVERED" && method
          ? `${input.note ? `${input.note} Â· ` : ""}Proof of delivery: ${method}${input.status === "DELIVERED" && codCollected !== null ? ` Â· COD collected ${codCollected.toFixed(2)}` : ""}`
          : input.note ?? null,
      location: input.location ?? null,
      cashReceived: input.status === "DELIVERED" ? (codCollected ?? input.cashReceived ?? null) : null,
      riderId: rider.id,
    },
    { userId },
  );

  if (input.status === "DELIVERED") {
    await prisma.shipment.update({
      where: { id: shipmentId },
      data: {
        ...(input.proofPhotoUrl?.trim() ? { proofPhotoUrl: input.proofPhotoUrl.trim() } : {}),
        ...(input.proofSignature?.trim() ? { proofSignature: input.proofSignature.trim() } : {}),
        ...(codCollected !== null ? { codCollected } : {}),
        maxAttempts: shipment.maxAttempts || settings.maxDeliveryAttempts || 3,
      },
    });
    await writeAudit({
      userId,
      action: "rider_delivery_completed",
      entityType: "Shipment",
      entityId: shipmentId,
      metadata: {
        orderNumber: shipment.order.orderNumber,
        proof: method,
        codCollected,
      },
    });
  } else if (input.status === "FAILED") {
    await writeAudit({
      userId,
      action: "rider_delivery_failed",
      entityType: "Shipment",
      entityId: shipmentId,
      metadata: {
        orderNumber: shipment.order.orderNumber,
        note: input.note || null,
      },
    });
  }

  if (input.status === "DELIVERED") {
    return getRiderShipment(userId, shipmentId);
  }
  return updatedView;
}

