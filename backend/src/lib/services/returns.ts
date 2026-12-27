import { z } from "zod";
import type { OrderStatus, Prisma, ReturnStatus } from "@prisma/client";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { invalidateCatalogCache } from "@/lib/cache";
import { roundMoney } from "@/lib/pricing";
import { returnWindowExpired } from "@/lib/orders";
import { createRefund, newReference } from "@/lib/services/refunds";
import { notify, notifyAdmins } from "@/lib/services/notifications";
import { getSettings } from "@/lib/services/settings";

export const createReturnSchema = z.object({
  orderId: z.string().trim().min(1),
  reason: z.string().trim().min(3).max(240),
  description: z.string().trim().max(1000).optional().nullable(),
  evidenceUrls: z.array(z.string().trim().max(500)).max(6).optional().default([]),
  preferredMethod: z.enum(["DROP_OFF", "PICKUP"]).optional().default("DROP_OFF"),
  scheduledAt: z.string().trim().optional().nullable(),
  items: z
    .array(
      z.object({
        orderItemId: z.string().trim().min(1),
        quantity: z.coerce.number().int().positive(),
        reason: z.string().trim().max(240).optional().nullable(),
      }),
    )
    .min(1),
});

export const decideReturnSchema = z.object({
  action: z.enum(["approve", "reject", "cancel"]),
  note: z.string().trim().max(500).optional().nullable(),
});

export const receiveReturnSchema = z.object({
  note: z.string().trim().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        itemId: z.string().trim().min(1),
        receivedQuantity: z.coerce.number().int().nonnegative(),
      }),
    )
    .optional(),
});

export const inspectReturnSchema = z.object({
  passed: z.boolean(),
  note: z.string().trim().max(500).optional().nullable(),
});

const OPEN_STATUSES: ReturnStatus[] = ["REQUESTED", "APPROVED", "RECEIVED", "INSPECTED"];

const returnInclude = {
  order: {
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      isGuest: true,
      customerName: true,
      email: true,
      phone: true,
      status: true,
      paymentMethod: true,
      paymentStatus: true,
      grandTotal: true,
      amountPaid: true,
      refundedTotal: true,
      currency: true,
      deliveredAt: true,
      returnWindowDays: true,
      items: {
        select: {
          id: true,
          productName: true,
          variantTitle: true,
          sku: true,
          image: true,
          unitPrice: true,
          quantity: true,
          returnedQuantity: true,
          variantId: true,
        },
      },
    },
  },
  items: true,
  refunds: true,
} satisfies Prisma.ReturnRequestInclude;

type ReturnWithRelations = Prisma.ReturnRequestGetPayload<{ include: typeof returnInclude }>;

function toReturnView(request: ReturnWithRelations) {
  return {
    id: request.id,
    reference: request.reference,
    orderId: request.orderId,
    orderNumber: request.order.orderNumber,
    customerName: request.order.customerName,
    email: request.order.email,
    phone: request.order.phone,
    orderStatus: request.order.status,
    orderGrandTotal: Number(request.order.grandTotal),
    orderAmountPaid: Number(request.order.amountPaid),
    currency: request.order.currency,
    reason: request.reason,
    description: request.description,
    evidenceUrls: request.evidenceUrls,
    preferredMethod: request.preferredMethod,
    scheduledAt: request.scheduledAt,
    returnShippingCost: Number(request.returnShippingCost),
    status: request.status,
    refundAmount: request.refundAmount !== null ? Number(request.refundAmount) : null,
    decisionNote: request.decisionNote,
    inspectedNote: request.inspectedNote,
    receivedAt: request.receivedAt,
    appealedAt: request.appealedAt,
    appealReason: request.appealReason,
    appealDecision: request.appealDecision,
    appealNote: request.appealNote,
    canAppeal: request.status === "INSPECTION_FAILED" && !request.appealDecision,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    items: request.items.map((item) => {
      const orderItem = request.order.items.find((oi) => oi.id === item.orderItemId);
      return {
        id: item.id,
        orderItemId: item.orderItemId,
        quantity: item.quantity,
        reason: item.reason,
        productName: orderItem?.productName ?? "Item",
        variantTitle: orderItem?.variantTitle ?? "",
        sku: orderItem?.sku ?? "",
        image: orderItem?.image ?? null,
        unitPrice: orderItem ? Number(orderItem.unitPrice) : 0,
        lineTotal: orderItem ? roundMoney(Number(orderItem.unitPrice) * item.quantity) : 0,
      };
    }),
    refunds: request.refunds.map((r) => ({
      id: r.id,
      reference: r.reference,
      amount: Number(r.amount),
      status: r.status,
      destination: r.destination,
      processedAt: r.processedAt,
      otpVerifiedAt: r.otpVerifiedAt,
      destinationVerifiedAt: r.destinationVerifiedAt,
      createdAt: r.createdAt,
    })),
  };
}

export type ReturnView = ReturnType<typeof toReturnView>;

export async function createReturnRequest(
  input: z.infer<typeof createReturnSchema>,
  actor: { userId?: string | null; guestEmail?: string | null },
) {
  const order = await prisma.order.findUnique({
    where: { id: input.orderId },
    include: { items: true, returnRequests: { where: { status: { in: OPEN_STATUSES } } } },
  });
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");

  const ownsOrder = actor.userId && order.userId === actor.userId;
  const guestOwnsOrder =
    order.isGuest &&
    !order.userId &&
    actor.guestEmail &&
    actor.guestEmail.toLowerCase() === order.email.toLowerCase();
  if (!ownsOrder && !guestOwnsOrder) {
    throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  }

  if (order.status !== "DELIVERED" && order.status !== "COMPLETED") {
    throw new AppError(
      "Returns can only be requested for delivered or completed orders",
      409,
      "ORDER_NOT_RETURNABLE",
    );
  }
  if (order.returnRequests.length > 0) {
    throw new AppError("A return request is already open for this order", 409, "RETURN_ALREADY_OPEN");
  }
  const settings = await getSettings();
  const windowDays = order.returnWindowDays ?? settings.returnWindowDays;
  if (returnWindowExpired(order.deliveredAt ?? order.completedAt, windowDays)) {
    throw new AppError(
      `The return window for this order has closed (${windowDays} days)`,
      422,
      "RETURN_WINDOW_EXPIRED",
    );
  }

  const orderItemMap = new Map(order.items.map((item) => [item.id, item]));
  const seen = new Set<string>();
  let estimatedRefund = 0;
  const returnItems: Array<{ orderItemId: string; quantity: number; reason: string | null }> = [];
  for (const requested of input.items) {
    if (seen.has(requested.orderItemId)) {
      throw new AppError("Duplicate item in return request", 422, "DUPLICATE_RETURN_ITEM");
    }
    seen.add(requested.orderItemId);
    const orderItem = orderItemMap.get(requested.orderItemId);
    if (!orderItem) {
      throw new AppError("One or more items do not belong to this order", 422, "ITEM_NOT_IN_ORDER");
    }
    const remaining = orderItem.quantity - orderItem.returnedQuantity;
    if (requested.quantity > remaining) {
      throw new AppError(
        `Only ${remaining} unit${remaining === 1 ? "" : "s"} of ${orderItem.productName} can be returned`,
        422,
        "RETURN_QUANTITY_EXCEEDED",
      );
    }
    estimatedRefund += Number(orderItem.unitPrice) * requested.quantity;
    returnItems.push({
      orderItemId: orderItem.id,
      quantity: requested.quantity,
      reason: requested.reason || null,
    });
  }

  let scheduledAt: Date | null = null;
  if (input.scheduledAt) {
    const parsed = new Date(input.scheduledAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new AppError("Choose a valid return date and time", 422, "INVALID_SCHEDULE");
    }
    if (parsed.getTime() < Date.now() - 60_000) {
      throw new AppError("The return pickup time must be in the future", 422, "INVALID_SCHEDULE");
    }
    scheduledAt = parsed;
  }
  if (input.preferredMethod === "PICKUP" && !scheduledAt) {
    throw new AppError(
      "Choose a pickup date and time for a courier-collected return",
      422,
      "SCHEDULE_REQUIRED",
    );
  }
  const returnShippingCost = settings.freeReturnShipping
    ? 0
    : roundMoney(Math.max(0, settings.returnShippingFee ?? 0));

  const previousStatus: OrderStatus = order.status;
  const created = await prisma.$transaction(async (tx) => {
    const request = await tx.returnRequest.create({
      data: {
        reference: newReference("RET"),
        orderId: order.id,
        userId: order.userId ?? actor.userId ?? null,
        guestEmail: order.isGuest ? order.email : null,
        previousOrderStatus: previousStatus,
        reason: input.reason,
        description: input.description || null,
        evidenceUrls: input.evidenceUrls ?? [],
        preferredMethod: input.preferredMethod,
        scheduledAt,
        returnShippingCost,
        status: "REQUESTED",
        refundAmount: roundMoney(estimatedRefund),
        items: { create: returnItems },
      },
      include: returnInclude,
    });
    await tx.order.update({ where: { id: order.id }, data: { status: "RETURN_REQUESTED" } });
    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: previousStatus,
        toStatus: "RETURN_REQUESTED",
        note: `Return requested (${request.reference})`,
        changedById: actor.userId ?? null,
      },
    });
    return request;
  });

  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "return_requested",
    entityType: "ReturnRequest",
    entityId: created.id,
    metadata: { reference: created.reference, orderNumber: order.orderNumber },
  });
  await notifyAdmins({
    category: "orderUpdates",
    type: "RETURN_REQUESTED",
    title: "New return request",
    body: `Return ${created.reference} was requested for order ${order.orderNumber}.`,
    data: { returnId: created.id, orderId: order.id },
  });
  await notify({
    userId: order.userId,
    email: order.email,
    phone: order.phone,
    category: "orderUpdates",
    type: "RETURN_REQUESTED",
    title: "Return request received",
    body: `We received your return request ${created.reference} for order ${order.orderNumber}. Our team will review it shortly.`,
    data: { returnId: created.id, orderId: order.id, orderNumber: order.orderNumber },
  });
  return toReturnView(created);
}

export async function listReturnsAdmin(options: { status?: ReturnStatus; orderId?: string } = {}) {
  const requests = await prisma.returnRequest.findMany({
    where: {
      ...(options.status ? { status: options.status } : {}),
      ...(options.orderId ? { orderId: options.orderId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: returnInclude,
  });
  return requests.map(toReturnView);
}

export async function listReturnsForOrder(orderId: string) {
  const requests = await prisma.returnRequest.findMany({
    where: { orderId },
    orderBy: { createdAt: "desc" },
    include: returnInclude,
  });
  return requests.map(toReturnView);
}

export async function listReturnsForUser(userId: string) {
  const requests = await prisma.returnRequest.findMany({
    where: { order: { userId } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: returnInclude,
  });
  return requests.map(toReturnView);
}

export async function getReturnRequest(id: string) {
  const request = await prisma.returnRequest.findUnique({ where: { id }, include: returnInclude });
  if (!request) throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
  return toReturnView(request);
}

export async function decideReturn(
  id: string,
  input: z.infer<typeof decideReturnSchema>,
  actor: { userId?: string | null; guestEmail?: string | null; isStaff?: boolean },
) {
  const existing = await prisma.returnRequest.findUnique({ where: { id }, include: returnInclude });
  if (!existing) throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");

  if (!actor.isStaff) {
    const owns = orderBelongsToActor(existing.order, actor);
    if (!owns) throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
    if (input.action !== "cancel") {
      throw new AppError("You can only cancel a return request", 403, "FORBIDDEN");
    }
    if (existing.status !== "REQUESTED") {
      throw new AppError("Only a pending return request can be cancelled", 409, "INVALID_STATUS");
    }
  }

  if (input.action === "approve") {
    if (existing.status !== "REQUESTED") {
      throw new AppError("Only requested returns can be approved", 409, "INVALID_STATUS");
    }
    const updated = await prisma.returnRequest.update({
      where: { id },
      data: { status: "APPROVED", decisionNote: input.note || existing.decisionNote },
      include: returnInclude,
    });
    await writeAudit({
      userId: actor.userId ?? undefined,
      action: "return_approved",
      entityType: "ReturnRequest",
      entityId: id,
      metadata: { reference: updated.reference },
    });
    await notify({
      userId: updated.order.userId,
      email: updated.order.email,
      phone: updated.order.phone,
      category: "orderUpdates",
      type: "RETURN_UPDATE",
      title: "Return request approved",
      body: `Your return request ${updated.reference} for order ${updated.order.orderNumber} was approved. Please hand the item(s) to our courier or drop them off at our store.`,
      data: { returnId: updated.id, orderId: updated.orderId },
    });
    return toReturnView(updated);
  }

  // reject or cancel
  if (existing.status !== "REQUESTED" && existing.status !== "APPROVED") {
    throw new AppError("This return request can no longer be cancelled", 409, "INVALID_STATUS");
  }
  const newStatus: ReturnStatus = input.action === "cancel" ? "CANCELLED" : "REJECTED";
  const nextOrderStatus: OrderStatus = existing.previousOrderStatus ?? "DELIVERED";
  const updated = await prisma.$transaction(async (tx) => {
    const request = await tx.returnRequest.update({
      where: { id },
      data: {
        status: newStatus,
        decisionNote: input.note || (input.action === "cancel" ? "Cancelled" : "Return rejected"),
      },
      include: returnInclude,
    });
    await tx.order.update({ where: { id: existing.orderId }, data: { status: nextOrderStatus } });
    await tx.orderStatusHistory.create({
      data: {
        orderId: existing.orderId,
        fromStatus: existing.order.status,
        toStatus: nextOrderStatus,
        note:
          input.action === "cancel"
            ? `Return ${existing.reference} cancelled${input.note ? `: ${input.note}` : ""}`
            : `Return ${existing.reference} rejected${input.note ? `: ${input.note}` : ""}`,
        changedById: actor.userId ?? null,
      },
    });
    return request;
  });
  await writeAudit({
    userId: actor.userId ?? undefined,
    action: input.action === "cancel" ? "return_cancelled" : "return_rejected",
    entityType: "ReturnRequest",
    entityId: id,
    metadata: { reference: updated.reference },
  });
  await notify({
    userId: existing.order.userId,
    email: existing.order.email,
    phone: existing.order.phone,
    category: "orderUpdates",
    type: "RETURN_UPDATE",
    title: input.action === "cancel" ? "Return request cancelled" : "Return request rejected",
    body:
      input.action === "cancel"
        ? `Return request ${existing.reference} for order ${existing.order.orderNumber} was cancelled.`
        : `Your return request ${existing.reference} for order ${existing.order.orderNumber} was rejected.${input.note ? ` Reason: ${input.note}` : ""}`,
    data: { returnId: existing.id, orderId: existing.orderId },
  });
  return toReturnView(updated);
}

export async function receiveReturn(
  id: string,
  input: z.infer<typeof receiveReturnSchema>,
  actor: { userId?: string | null },
) {
  const existing = await prisma.returnRequest.findUnique({ where: { id }, include: returnInclude });
  if (!existing) throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
  if (existing.status !== "APPROVED" && existing.status !== "REQUESTED") {
    throw new AppError("Only approved return requests can be received", 409, "INVALID_STATUS");
  }
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: existing.orderId },
    include: { items: true, payments: { where: { status: "SUCCESSFUL" }, orderBy: { createdAt: "desc" } } },
  });

  let itemsTotal = 0;
  for (const item of existing.items) {
    const orderItem = order.items.find((oi) => oi.id === item.orderItemId);
    if (orderItem) itemsTotal += Number(orderItem.unitPrice) * item.quantity;
  }
  const refundAmount = roundMoney(
    Math.max(0, itemsTotal - Number(existing.returnShippingCost ?? 0)),
  );

  const updated = await prisma.$transaction(async (tx) => {
    for (const item of existing.items) {
      const orderItem = order.items.find((oi) => oi.id === item.orderItemId);
      if (orderItem?.variantId) {
        const variant = await tx.productVariant.findUnique({ where: { id: orderItem.variantId } });
        if (variant) {
          const before = variant.stockQuantity;
          const after = before + item.quantity;
          await tx.productVariant.update({
            where: { id: variant.id },
            data: { stockQuantity: after },
          });
          await tx.stockMovement.create({
            data: {
              variantId: variant.id,
              type: "RETURN",
              quantityDelta: item.quantity,
              quantityBefore: before,
              quantityAfter: after,
              reason: `Return ${existing.reference} received`,
              reference: existing.reference,
              userId: actor.userId ?? null,
            },
          });
        }
      }
      if (orderItem) {
        await tx.orderItem.update({
          where: { id: orderItem.id },
          data: { returnedQuantity: { increment: item.quantity } },
        });
      }
    }

    const request = await tx.returnRequest.update({
      where: { id },
      data: {
        status: "RECEIVED",
        receivedAt: new Date(),
        inspectedNote: input.note || existing.inspectedNote,
        refundAmount,
      },
      include: returnInclude,
    });

    let refund: { id: string; reference: string } | null = null;
    if (refundAmount > 0 && Number(order.amountPaid) > 0) {
      const refundRecord = await createRefund(
        {
          orderId: order.id,
          paymentId: order.payments[0]?.id ?? null,
          returnRequestId: id,
          amount: refundAmount,
          reason: `Return ${existing.reference}: ${existing.reason}`,
          destination: "Original payment method",
          requestedById: actor.userId ?? null,
        },
        tx,
      );
      refund = { id: refundRecord.id, reference: refundRecord.reference };
    }

    return { request, refund };
  });
  invalidateCatalogCache(["catalog", "products"]);

  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "return_received",
    entityType: "ReturnRequest",
    entityId: id,
    metadata: {
      reference: updated.request.reference,
      refundAmount,
      refundReference: updated.refund?.reference ?? null,
    },
  });
  await notifyAdmins({
    category: "orderUpdates",
    type: "REFUND_REQUESTED",
    title: refundAmount > 0 ? "Refund awaiting approval" : "Return received",
    body:
      refundAmount > 0
        ? `Return ${existing.reference} was received; refund of ${refundAmount.toLocaleString()} ${order.currency} is ready for review.`
        : `Return ${existing.reference} was received.`,
    data: { returnId: id, orderId: order.id, refundId: updated.refund?.id ?? null },
  });
  await notify({
    userId: order.userId,
    email: order.email,
    phone: order.phone,
    category: "orderUpdates",
    type: "RETURN_UPDATE",
    title: "Return received",
    body:
      refundAmount > 0
        ? `We received your returned item(s) for order ${order.orderNumber}. A refund of ${refundAmount.toLocaleString()} ${order.currency} has been queued.`
        : `We received your returned item(s) for order ${order.orderNumber}.`,
    data: { returnId: id, orderId: order.id },
  });
  return toReturnView(updated.request);
}

export async function inspectReturn(
  id: string,
  input: z.infer<typeof inspectReturnSchema>,
  actor: { userId?: string | null },
) {
  const existing = await prisma.returnRequest.findUnique({ where: { id }, include: returnInclude });
  if (!existing) throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
  if (existing.status !== "RECEIVED") {
    throw new AppError("Only received returns can be inspected", 409, "INVALID_STATUS");
  }
  const order = await prisma.order.findUniqueOrThrow({
    where: { id: existing.orderId },
    include: { items: true },
  });

  if (input.passed) {
    const updated = await prisma.returnRequest.update({
      where: { id },
      data: { status: "INSPECTED", inspectedNote: input.note || existing.inspectedNote },
      include: returnInclude,
    });
    await writeAudit({
      userId: actor.userId ?? undefined,
      action: "return_inspected",
      entityType: "ReturnRequest",
      entityId: id,
      metadata: { reference: updated.reference, passed: true },
    });
    await notify({
      userId: order.userId,
      email: order.email,
      phone: order.phone,
      category: "orderUpdates",
      type: "RETURN_UPDATE",
      title: "Return inspected",
      body: `Your return ${updated.reference} was inspected and accepted. Any refund will be processed shortly.`,
      data: { returnId: id, orderId: order.id },
    });
    return toReturnView(updated);
  }

  const note = input.note || "Item failed inspection";
  const revertStatus: OrderStatus = existing.previousOrderStatus ?? "DELIVERED";
  const updated = await prisma.$transaction(async (tx) => {
    for (const item of existing.items) {
      const orderItem = order.items.find((oi) => oi.id === item.orderItemId);
      if (orderItem?.variantId) {
        const variant = await tx.productVariant.findUnique({ where: { id: orderItem.variantId } });
        if (variant && variant.stockQuantity > 0) {
          const qty = Math.min(item.quantity, variant.stockQuantity);
          const before = variant.stockQuantity;
          const after = before - qty;
          await tx.productVariant.update({
            where: { id: variant.id },
            data: { stockQuantity: after },
          });
          await tx.stockMovement.create({
            data: {
              variantId: variant.id,
              type: "DAMAGE",
              quantityDelta: -qty,
              quantityBefore: before,
              quantityAfter: after,
              reason: `Return ${existing.reference} failed inspection: ${note}`,
              reference: existing.reference,
              userId: actor.userId ?? null,
            },
          });
        }
      }
      if (orderItem) {
        await tx.orderItem.update({
          where: { id: orderItem.id },
          data: { returnedQuantity: Math.max(0, orderItem.returnedQuantity - item.quantity) },
        });
      }
    }
    await tx.refund.updateMany({
      where: { returnRequestId: id, status: { in: ["REQUESTED", "APPROVED"] } },
      data: {
        status: "REJECTED",
        decisionNote: `Inspection failed: ${note}`,
        decidedById: actor.userId ?? null,
      },
    });
    const request = await tx.returnRequest.update({
      where: { id },
      data: { status: "INSPECTION_FAILED", inspectedNote: note },
      include: returnInclude,
    });
    await tx.order.update({ where: { id: order.id }, data: { status: revertStatus } });
    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: revertStatus,
        note: `Return ${existing.reference} failed inspection: ${note}`,
        changedById: actor.userId ?? null,
      },
    });
    return request;
  });
  invalidateCatalogCache(["catalog", "products"]);

  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "return_inspection_failed",
    entityType: "ReturnRequest",
    entityId: id,
    metadata: { reference: existing.reference, note },
  });
  await notify({
    userId: order.userId,
    email: order.email,
    phone: order.phone,
    category: "orderUpdates",
    type: "RETURN_UPDATE",
    title: "Return inspection failed",
    body: `Your return ${existing.reference} for order ${order.orderNumber} failed inspection: ${note}. The order has been restored to ${revertStatus.replaceAll("_", " ").toLowerCase()}.`,
    data: { returnId: id, orderId: order.id },
  });
  return toReturnView(updated);
}

export async function completeReturn(id: string, note: string | null | undefined, actor: { userId?: string | null }) {
  const existing = await prisma.returnRequest.findUnique({ where: { id }, include: returnInclude });
  if (!existing) throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
  if (existing.status !== "INSPECTED" && existing.status !== "REFUNDED") {
    throw new AppError("Only inspected or refunded returns can be completed", 409, "INVALID_STATUS");
  }
  const updated = await prisma.returnRequest.update({
    where: { id },
    data: { status: "COMPLETED", ...(note ? { decisionNote: note } : {}) },
    include: returnInclude,
  });
  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "return_completed",
    entityType: "ReturnRequest",
    entityId: id,
    metadata: { reference: updated.reference },
  });
  return toReturnView(updated);
}

function orderBelongsToActor(
  order: { userId: string | null; isGuest: boolean; email: string },
  actor: { userId?: string | null; guestEmail?: string | null },
): boolean {
  if (actor.userId && order.userId === actor.userId) return true;
  if (order.isGuest && !order.userId && actor.guestEmail) {
    return actor.guestEmail.toLowerCase() === order.email.toLowerCase();
  }
  return false;
}

export const appealReturnSchema = z.object({
  reason: z.string().trim().min(5, "Explain why the inspection decision should be reviewed").max(500),
});

export async function appealReturn(
  id: string,
  input: z.infer<typeof appealReturnSchema>,
  actor: { userId?: string | null; guestEmail?: string | null },
) {
  const existing = await prisma.returnRequest.findUnique({ where: { id }, include: returnInclude });
  if (!existing) throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
  if (!orderBelongsToActor(existing.order, actor)) {
    throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
  }
  if (existing.status !== "INSPECTION_FAILED") {
    throw new AppError("Only returns that failed inspection can be appealed", 409, "INVALID_STATUS");
  }
  if (existing.appealDecision) {
    throw new AppError("This return has already been appealed", 409, "APPEAL_ALREADY_SUBMITTED");
  }
  const updated = await prisma.returnRequest.update({
    where: { id },
    data: {
      appealReason: input.reason,
      appealedAt: new Date(),
      appealDecision: "PENDING",
      appealNote: null,
    },
    include: returnInclude,
  });
  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "return_appealed",
    entityType: "ReturnRequest",
    entityId: id,
    metadata: { reference: updated.reference, reason: input.reason },
  });
  await notifyAdmins({
    category: "orderUpdates",
    type: "RETURN_APPEAL",
    title: "Return inspection appeal",
    body: `${existing.order.customerName} appealed the failed inspection of return ${updated.reference}: ${input.reason}`,
    data: { returnId: id, orderId: existing.orderId },
  });
  return toReturnView(updated);
}

export const decideAppealSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  note: z.string().trim().max(500).optional().nullable(),
});

export async function decideReturnAppeal(
  id: string,
  input: z.infer<typeof decideAppealSchema>,
  actorId: string,
) {
  const existing = await prisma.returnRequest.findUnique({ where: { id }, include: returnInclude });
  if (!existing) throw new AppError("Return request not found", 404, "RETURN_NOT_FOUND");
  if (existing.appealDecision !== "PENDING") {
    throw new AppError("This return has no pending appeal", 409, "NO_PENDING_APPEAL");
  }
  const approved = input.action === "APPROVE";
  const updated = await prisma.returnRequest.update({
    where: { id },
    data: {
      appealDecision: approved ? "APPROVED" : "REJECTED",
      appealNote: input.note || null,
      ...(approved ? { status: "INSPECTED", inspectedNote: input.note || existing.inspectedNote } : {}),
    },
    include: returnInclude,
  });
  if (approved) {
    await prisma.orderStatusHistory.create({
      data: {
        orderId: existing.orderId,
        fromStatus: existing.order.status,
        toStatus: existing.order.status,
        note: `Return ${existing.reference} appeal approved; item accepted for refund`,
        changedById: actorId,
      },
    });
  }
  await writeAudit({
    userId: actorId,
    action: approved ? "return_appeal_approved" : "return_appeal_rejected",
    entityType: "ReturnRequest",
    entityId: id,
    metadata: { reference: existing.reference, note: input.note || null },
  });
  await notify({
    userId: existing.order.userId,
    email: existing.order.email,
    phone: existing.order.phone,
    category: "orderUpdates",
    type: "RETURN_UPDATE",
    title: approved ? "Return appeal approved" : "Return appeal declined",
    body: approved
      ? `Good news - your appeal for return ${existing.reference} was approved. Your return has been accepted and the refund will be processed shortly.${input.note ? ` Note: ${input.note}` : ""}`
      : `Your appeal for return ${existing.reference} was declined.${input.note ? ` Reason: ${input.note}` : ""}`,
    data: { returnId: id, orderId: existing.orderId },
  });
  return toReturnView(updated);
}
