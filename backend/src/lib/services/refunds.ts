import { randomBytes } from "node:crypto";
import type { Prisma, RefundStatus } from "@prisma/client";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { roundMoney } from "@/lib/pricing";
import {
  computeRefundableAmount,
  orderStatusAfterRefund,
  paymentMethodLabel,
} from "@/lib/orders";
import { notify } from "@/lib/services/notifications";
import { recordRefundAdjustmentsForOrder } from "@/lib/services/seller-finance";

export function newReference(prefix: string): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const random = randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${stamp}-${random}`;
}

export async function createRefund(
  input: {
    orderId: string;
    paymentId?: string | null;
    returnRequestId?: string | null;
    amount: number;
    reason: string;
    destination?: string | null;
    requestedById?: string | null;
  },
  tx?: Prisma.TransactionClient,
) {
  const client = tx ?? prisma;
  const amount = roundMoney(input.amount);
  if (amount <= 0) {
    throw new AppError("Refund amount must be positive", 422, "INVALID_REFUND_AMOUNT");
  }
  return client.refund.create({
    data: {
      reference: newReference("REF"),
      orderId: input.orderId,
      paymentId: input.paymentId ?? null,
      returnRequestId: input.returnRequestId ?? null,
      amount,
      reason: input.reason,
      status: "REQUESTED",
      destination: input.destination ?? "Original payment method",
      requestedById: input.requestedById ?? null,
    },
  });
}

const refundInclude = {
  order: {
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      email: true,
      phone: true,
      grandTotal: true,
      amountPaid: true,
      refundedTotal: true,
      status: true,
      paymentMethod: true,
      userId: true,
      currency: true,
    },
  },
  payment: { select: { id: true, reference: true, method: true, status: true } },
  returnRequest: { select: { id: true, reference: true, status: true } },
} satisfies Prisma.RefundInclude;

type RefundWithRelations = Prisma.RefundGetPayload<{ include: typeof refundInclude }>;

export function toRefundView(refund: RefundWithRelations) {
  return {
    id: refund.id,
    reference: refund.reference,
    orderId: refund.orderId,
    orderNumber: refund.order.orderNumber,
    customerName: refund.order.customerName,
    email: refund.order.email,
    amount: Number(refund.amount),
    reason: refund.reason,
    status: refund.status,
    destination: refund.destination,
    otpVerifiedAt: refund.otpVerifiedAt,
    destinationVerifiedAt: refund.destinationVerifiedAt,
    decisionNote: refund.decisionNote,
    processedAt: refund.processedAt,
    createdAt: refund.createdAt,
    updatedAt: refund.updatedAt,
    paymentMethod: refund.payment?.method ?? refund.order.paymentMethod,
    orderGrandTotal: Number(refund.order.grandTotal),
    orderAmountPaid: Number(refund.order.amountPaid),
    orderRefundedTotal: Number(refund.order.refundedTotal),
    refundableRemaining: computeRefundableAmount({
      amountPaid: Number(refund.order.amountPaid),
      refundedTotal: Number(refund.order.refundedTotal),
      requested: Number(refund.order.amountPaid),
    }),
    returnRequest: refund.returnRequest
      ? { id: refund.returnRequest.id, reference: refund.returnRequest.reference, status: refund.returnRequest.status }
      : null,
    payment: refund.payment ? { id: refund.payment.id, reference: refund.payment.reference, status: refund.payment.status } : null,
  };
}

export async function listRefundsAdmin(options: { status?: RefundStatus; orderId?: string } = {}) {
  const refunds = await prisma.refund.findMany({
    where: {
      ...(options.status ? { status: options.status } : {}),
      ...(options.orderId ? { orderId: options.orderId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: refundInclude,
  });
  return refunds.map(toRefundView);
}

export async function listRefundsForOrder(orderId: string) {
  const refunds = await prisma.refund.findMany({
    where: { orderId },
    orderBy: { createdAt: "desc" },
    include: refundInclude,
  });
  return refunds.map(toRefundView);
}

export async function decideRefund(input: {
  id: string;
  action: "approve" | "reject" | "process";
  note?: string | null;
  actorId?: string | null;
}) {
  const existing = await prisma.refund.findUnique({
    where: { id: input.id },
    include: refundInclude,
  });
  if (!existing) throw new AppError("Refund not found", 404, "REFUND_NOT_FOUND");
  if (existing.status === "PROCESSED" && input.action === "process") {
    return toRefundView(existing);
  }
  if (existing.status === "REJECTED" || existing.status === "FAILED") {
    throw new AppError(`Refund is already ${existing.status.toLowerCase()}`, 409, "INVALID_STATUS");
  }

  if (input.action === "approve") {
    if (existing.status !== "REQUESTED") {
      throw new AppError("Only requested refunds can be approved", 409, "INVALID_STATUS");
    }
    const updated = await prisma.refund.update({
      where: { id: existing.id },
      data: {
        status: "APPROVED",
        decidedById: input.actorId ?? null,
        decisionNote: input.note || existing.decisionNote,
      },
      include: refundInclude,
    });
    await writeAudit({
      userId: input.actorId ?? undefined,
      action: "refund_approved",
      entityType: "Refund",
      entityId: updated.id,
      metadata: { reference: updated.reference, amount: Number(updated.amount) },
    });
    return toRefundView(updated);
  }

  if (input.action === "reject") {
    if (existing.status === "APPROVED" || existing.status === "REQUESTED" || existing.status === "PROCESSING") {
      const updated = await prisma.$transaction(async (tx) => {
        const refund = await tx.refund.update({
          where: { id: existing.id },
          data: {
            status: "REJECTED",
            decidedById: input.actorId ?? null,
            decisionNote: input.note || "Refund rejected",
          },
          include: refundInclude,
        });
        if (existing.returnRequestId) {
          await tx.returnRequest.update({
            where: { id: existing.returnRequestId },
            data: { status: "COMPLETED", decisionNote: input.note || "Refund rejected" },
          });
        }
        return refund;
      });
      await writeAudit({
        userId: input.actorId ?? undefined,
        action: "refund_rejected",
        entityType: "Refund",
        entityId: updated.id,
        metadata: { reference: updated.reference },
      });
      await notify({
        userId: existing.order.userId,
        email: existing.order.email,
        phone: existing.order.phone,
        category: "orderUpdates",
        type: "REFUND_UPDATE",
        title: "Refund update",
        body: `Your refund request ${existing.reference} for order ${existing.order.orderNumber} was rejected.${input.note ? ` Reason: ${input.note}` : ""}`,
        data: { orderId: existing.orderId, refundId: existing.id },
      });
      return toRefundView(updated);
    }
    throw new AppError("Refund cannot be rejected at this stage", 409, "INVALID_STATUS");
  }

  // process
  if (existing.status !== "APPROVED" && existing.status !== "REQUESTED") {
    throw new AppError("Only approved refunds can be processed", 409, "INVALID_STATUS");
  }
  if (existing.status === "REQUESTED") {
    throw new AppError("Approve the refund before processing it", 409, "REFUND_NOT_APPROVED");
  }
  if (existing.order.userId && !existing.destinationVerifiedAt) {
    throw new AppError(
      "Ask the customer to verify the refund destination with the OTP sent to their email before processing the refund.",
      409,
      "REFUND_DESTINATION_UNVERIFIED",
    );
  }
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUniqueOrThrow({ where: { id: existing.orderId } });
    if (order.status === "REFUNDED") {
      throw new AppError("Order is already fully refunded", 409, "ALREADY_REFUNDED");
    }
    const amountPaid = Number(order.amountPaid);
    const refundedTotal = Number(order.refundedTotal);
    const refundable = computeRefundableAmount({
      amountPaid,
      refundedTotal,
      requested: Number(existing.amount),
    });
    if (refundable <= 0) {
      throw new AppError("Nothing remains to refund on this order", 409, "NOTHING_TO_REFUND");
    }
    const newRefundedTotal = roundMoney(refundedTotal + refundable);
    const grandTotal = Number(order.grandTotal);
    const nextStatus = orderStatusAfterRefund(newRefundedTotal, grandTotal) ?? "PARTIALLY_REFUNDED";
    const refund = await tx.refund.update({
      where: { id: existing.id },
      data: {
        status: "PROCESSED",
        amount: refundable,
        processedAt: new Date(),
        decidedById: input.actorId ?? existing.decidedById,
        decisionNote: input.note || existing.decisionNote,
      },
      include: refundInclude,
    });
    await tx.order.update({
      where: { id: order.id },
      data: {
        refundedTotal: newRefundedTotal,
        status: nextStatus,
        ...(nextStatus === "REFUNDED" ? { paymentStatus: "REFUNDED" as const } : {}),
      },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        fromStatus: order.status,
        toStatus: nextStatus,
        note: `Refund ${refund.reference} processed (${refundable.toFixed(2)})`,
        changedById: input.actorId ?? null,
      },
    });
    if (existing.paymentId && newRefundedTotal >= grandTotal - 0.005) {
      await tx.payment.update({
        where: { id: existing.paymentId },
        data: { status: "REFUNDED" },
      });
    }
    if (existing.returnRequestId) {
      await tx.returnRequest.update({
        where: { id: existing.returnRequestId },
        data: { status: "REFUNDED", refundAmount: refundable, decisionNote: input.note || existing.decisionNote },
      });
    }
    await recordRefundAdjustmentsForOrder(tx, {
      orderId: order.id,
      refundReference: refund.reference,
      refundAmount: refundable,
      actorId: input.actorId ?? null,
    });
    return refund;
  });
  await writeAudit({
    userId: input.actorId ?? undefined,
    action: "refund_processed",
    entityType: "Refund",
    entityId: result.id,
    metadata: { reference: result.reference, amount: Number(result.amount) },
  });
  await notify({
    userId: existing.order.userId,
    email: existing.order.email,
    phone: existing.order.phone,
    category: "orderUpdates",
    type: "REFUND_UPDATE",
    title: "Refund processed",
    body: `A refund of ${Number(result.amount).toFixed(2)} ${existing.order.currency} for order ${existing.order.orderNumber} has been processed to ${result.destination ?? "your original payment method"}.`,
    data: { orderId: existing.orderId, refundId: result.id },
  });
  return toRefundView(result);
}

// ---------------------------------------------------------------- Refund destination verification (OTP)

const otpRefundInclude = {
  order: {
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      isGuest: true,
      email: true,
      phone: true,
      customerName: true,
      currency: true,
    },
  },
} satisfies Prisma.RefundInclude;

async function loadRefundForOtp(refundId: string) {
  const refund = await prisma.refund.findUnique({
    where: { id: refundId },
    include: otpRefundInclude,
  });
  if (!refund) throw new AppError("Refund not found", 404, "REFUND_NOT_FOUND");
  return refund;
}

function assertOwnsRefund(
  order: { userId: string | null; email: string },
  actor: { userId?: string | null; guestEmail?: string | null },
) {
  const owns = actor.userId
    ? order.userId === actor.userId
    : Boolean(
        actor.guestEmail &&
          order.userId === null &&
          order.email.toLowerCase() === actor.guestEmail.toLowerCase(),
      );
  if (!owns) throw new AppError("Refund not found", 404, "REFUND_NOT_FOUND");
}

function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  if (!domain) return "***";
  const visible = name.slice(0, Math.min(2, name.length));
  return `${visible}${"*".repeat(Math.max(2, name.length - visible.length))}@${domain}`;
}

export async function sendRefundVerificationOtp(
  refundId: string,
  actor: { userId?: string | null; guestEmail?: string | null },
) {
  const refund = await loadRefundForOtp(refundId);
  assertOwnsRefund(refund.order, actor);
  if (refund.destinationVerifiedAt) {
    return { alreadyVerified: true, destination: refund.destination, maskedEmail: maskEmail(refund.order.email) };
  }
  const { issueOtp, devOtpPayload } = await import("@/lib/services/otp");
  const issued = await issueOtp({
    userId: refund.order.userId,
    identifier: refund.order.email,
    purpose: "REFUND_VERIFY",
    channel: "email",
  });
  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "refund_otp_sent",
    entityType: "Refund",
    entityId: refundId,
    metadata: { reference: refund.reference },
  });
  return {
    sent: true,
    destination: refund.destination,
    maskedEmail: maskEmail(refund.order.email),
    expiresAt: issued.expiresAt,
    ...devOtpPayload(issued),
  };
}

export async function verifyRefundDestinationOtp(
  refundId: string,
  input: { code?: string | null; token?: string | null },
  actor: { userId?: string | null; guestEmail?: string | null },
) {
  const refund = await loadRefundForOtp(refundId);
  assertOwnsRefund(refund.order, actor);
  if (refund.destinationVerifiedAt) {
    return { verified: true, destination: refund.destination };
  }
  const { verifyOtp } = await import("@/lib/services/otp");
  await verifyOtp({
    identifier: refund.order.email,
    purposes: ["REFUND_VERIFY"],
    code: input.code ?? undefined,
    token: input.token ?? undefined,
  });
  const now = new Date();
  await prisma.refund.update({
    where: { id: refundId },
    data: { otpVerifiedAt: now, destinationVerifiedAt: now },
  });
  await writeAudit({
    userId: actor.userId ?? undefined,
    action: "refund_destination_verified",
    entityType: "Refund",
    entityId: refundId,
    metadata: { reference: refund.reference },
  });
  return { verified: true, destination: refund.destination };
}
