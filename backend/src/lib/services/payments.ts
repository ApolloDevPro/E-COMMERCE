import { Prisma, type Payment, type PaymentMethod, type PaymentStatus } from "@prisma/client";
import { config } from "@/lib/config";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import { roundMoney } from "@/lib/pricing";
import { paymentMethodLabel } from "@/lib/orders";
import { createRefund, newReference } from "@/lib/services/refunds";
import { notify } from "@/lib/services/notifications";
import { getSettings } from "@/lib/services/settings";

export const PAYMENT_METHODS: PaymentMethod[] = [
  "MTN_MOBILE_MONEY",
  "AIRTEL_MONEY",
  "CARD",
  "BANK_TRANSFER",
  "CASH_ON_DELIVERY",
];

export function providerFor(method: PaymentMethod): string {
  switch (method) {
    case "MTN_MOBILE_MONEY":
      return "mtn_momo";
    case "AIRTEL_MONEY":
      return "airtel_money";
    case "CARD":
      return "card_gateway";
    case "BANK_TRANSFER":
      return "bank_transfer";
    case "CASH_ON_DELIVERY":
      return "cod";
  }
}

export function paymentInstructions(method: PaymentMethod, reference: string, amount: number, phone?: string | null) {
  switch (method) {
    case "MTN_MOBILE_MONEY":
      return {
        title: "Pay with MTN Mobile Money",
        steps: [
          `Dial *165# and choose Send Money.`,
          `Send UGX ${amount.toLocaleString()} to the ShopKart merchant number shown on your order page.`,
          `Use "${reference}" as the payment reason so we can match your payment.`,
          "Your order is confirmed as soon as the payment is verified.",
        ],
        payerHint: phone ?? undefined,
      };
    case "AIRTEL_MONEY":
      return {
        title: "Pay with Airtel Money",
        steps: [
          "Dial *185# and choose Send Money.",
          `Send UGX ${amount.toLocaleString()} to the ShopKart merchant number shown on your order page.`,
          `Use "${reference}" as the payment reason.`,
          "Your order is confirmed once Airtel Money confirms the payment.",
        ],
        payerHint: phone ?? undefined,
      };
    case "CARD":
      return {
        title: "Pay by card",
        steps: [
          `A secure payment link for UGX ${amount.toLocaleString()} has been created under reference ${reference}.`,
          "Visa and Mastercard are accepted through our payment gateway.",
          "Never share your card PIN or full card number with anyone.",
        ],
        payerHint: undefined,
      };
    case "BANK_TRANSFER":
      return {
        title: "Pay by bank transfer",
        steps: [
          `Transfer UGX ${amount.toLocaleString()} to the ShopKart bank account shown on your order page.`,
          `Use "${reference}" as the transfer narrative.`,
          "Finance staff confirm the transfer before the order is processed.",
        ],
        payerHint: undefined,
      };
    default:
      return {
        title: "Cash on delivery",
        steps: ["Pay the rider in cash when your order arrives."],
        payerHint: phone ?? undefined,
      };
  }
}

export type PaymentView = {
  id: string;
  orderId: string;
  reference: string;
  provider: string;
  method: PaymentMethod;
  methodLabel: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  providerTransactionId: string | null;
  failureReason: string | null;
  processedAt: Date | null;
  createdAt: Date;
  instructions?: ReturnType<typeof paymentInstructions>;
  devSimulate?: boolean;
};

export function toPaymentView(payment: Payment, includeInstructions = false): PaymentView {
  const view: PaymentView = {
    id: payment.id,
    orderId: payment.orderId,
    reference: payment.reference,
    provider: payment.provider,
    method: payment.method,
    methodLabel: paymentMethodLabel(payment.method),
    amount: Number(payment.amount),
    currency: payment.currency,
    status: payment.status,
    providerTransactionId: payment.providerTransactionId,
    failureReason: payment.failureReason,
    processedAt: payment.processedAt,
    createdAt: payment.createdAt,
  };
  if (includeInstructions) {
    view.instructions = paymentInstructions(payment.method, payment.reference, Number(payment.amount), payment.payerPhone);
    view.devSimulate = Boolean(config.exposeDevCodes && payment.status !== "SUCCESSFUL");
  }
  return view;
}

export async function initiatePayment(
  orderId: string,
  methodInput?: PaymentMethod | null,
  actorId?: string | null,
) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { payments: { orderBy: { createdAt: "desc" } } },
  });
  if (!order) throw new AppError("Order not found", 404, "ORDER_NOT_FOUND");
  if (order.paymentStatus === "SUCCESSFUL") {
    const paid = order.payments.find((p) => p.status === "SUCCESSFUL");
    if (paid) return { payment: toPaymentView(paid, true), orderNumber: order.orderNumber };
    throw new AppError("This order is already paid", 409, "ALREADY_PAID");
  }
  if (order.status === "CANCELLED") {
    throw new AppError("Cancelled orders cannot be paid", 409, "ORDER_CANCELLED");
  }
  const method = methodInput ?? order.paymentMethod;
  if (method === "CASH_ON_DELIVERY") {
    throw new AppError("Cash on delivery is collected when the order is delivered", 422, "COD_NO_PREPAYMENT");
  }
  if (method !== order.paymentMethod) {
    const settings = await getSettings();
    if (!settings.paymentMethodsEnabled.includes(method)) {
      throw new AppError("This payment method is not available", 422, "PAYMENT_METHOD_UNAVAILABLE");
    }
  }
  const pending = order.payments.find((p) => p.status === "PENDING" && p.method === method);
  if (pending) {
    return { payment: toPaymentView(pending, true), orderNumber: order.orderNumber };
  }
  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        orderId: order.id,
        reference: newReference("PAY"),
        provider: providerFor(method),
        method,
        amount: order.grandTotal,
        currency: order.currency,
        status: "PENDING",
        payerName: order.customerName,
        payerPhone: order.phone,
      },
    });
    if (method !== order.paymentMethod) {
      await tx.order.update({ where: { id: order.id }, data: { paymentMethod: method } });
    }
    if (order.status === "PENDING") {
      await tx.order.update({ where: { id: order.id }, data: { status: "AWAITING_PAYMENT" } });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: "PENDING",
          toStatus: "AWAITING_PAYMENT",
          note: `Payment initiated (${paymentMethodLabel(method)})`,
          changedById: actorId ?? null,
        },
      });
    }
    return created;
  });
  await writeAudit({
    userId: actorId ?? undefined,
    action: "payment_initiated",
    entityType: "Payment",
    entityId: payment.id,
    metadata: { reference: payment.reference, orderNumber: order.orderNumber, method },
  });
  return { payment: toPaymentView(payment, true), orderNumber: order.orderNumber };
}

export async function getPaymentByReference(reference: string, includeInstructions = false) {
  const payment = await prisma.payment.findUnique({ where: { reference } });
  if (!payment) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  return toPaymentView(payment, includeInstructions);
}

export type PaymentResult = {
  payment: PaymentView;
  alreadyProcessed?: boolean;
  duplicate?: boolean;
  flaggedForRefund?: boolean;
  latePayment?: boolean;
  orderConfirmed?: boolean;
};

export async function applyPaymentResult(input: {
  reference: string;
  status: "SUCCESSFUL" | "FAILED" | "PENDING";
  providerTransactionId?: string | null;
  amount?: number | null;
  reason?: string | null;
  actorId?: string | null;
}): Promise<PaymentResult> {
  const payment = await prisma.payment.findUnique({
    where: { reference: input.reference },
    include: { order: true },
  });
  if (!payment) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  const order = payment.order;

  if (payment.status === "SUCCESSFUL" || payment.status === "REFUNDED") {
    if (input.status !== "SUCCESSFUL") {
      return { payment: toPaymentView(payment), alreadyProcessed: true };
    }
    const txn = input.providerTransactionId ?? null;
    if (!txn || txn === payment.providerTransactionId) {
      return { payment: toPaymentView(payment), alreadyProcessed: true };
    }
    const existing = await prisma.refund.findFirst({
      where: {
        orderId: order.id,
        reason: { contains: txn },
        status: { in: ["REQUESTED", "APPROVED", "PROCESSING"] },
      },
    });
    if (!existing) {
      await createRefund({
        orderId: order.id,
        paymentId: payment.id,
        amount: Number(payment.amount),
        reason: `Duplicate/late payment (txn ${txn})`,
        destination: "Refund to payer",
        requestedById: input.actorId ?? null,
      });
      await writeAudit({
        userId: input.actorId ?? undefined,
        action: "duplicate_payment_flagged",
        entityType: "Payment",
        entityId: payment.id,
        metadata: { reference: payment.reference, txn },
      });
    }
    return { payment: toPaymentView(payment), duplicate: true, flaggedForRefund: true };
  }

  if (input.status === "PENDING") {
    return { payment: toPaymentView(payment) };
  }

  if (input.status === "FAILED") {
    const updated = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: "FAILED",
        failureReason: input.reason ?? "Payment failed",
        processedAt: new Date(),
        ...(input.providerTransactionId ? { providerTransactionId: input.providerTransactionId } : {}),
      },
    });
    await writeAudit({
      userId: input.actorId ?? undefined,
      action: "payment_failed",
      entityType: "Payment",
      entityId: payment.id,
      metadata: { reference: payment.reference, reason: input.reason ?? null },
    });
    await notify({
      userId: order.userId,
      email: order.email,
      phone: order.phone,
      category: "orderUpdates",
      type: "PAYMENT_FAILED",
      title: "Payment failed",
      body: `We could not confirm payment ${payment.reference} for order ${order.orderNumber}. You can retry payment from your order page.`,
      data: { orderId: order.id, orderNumber: order.orderNumber, reference: payment.reference },
    });
    return { payment: toPaymentView(updated) };
  }

  // SUCCESSFUL
  if (
    input.amount !== undefined &&
    input.amount !== null &&
    Math.abs(input.amount - Number(payment.amount)) > 0.01
  ) {
    throw new AppError("Payment amount does not match the order amount", 422, "AMOUNT_MISMATCH");
  }
  const providerTransactionId =
    input.providerTransactionId ?? payment.providerTransactionId ?? `AUTO-${payment.reference}`;

  let result: PaymentResult;
  try {
    result = await prisma.$transaction(async (tx) => {
      const fresh = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
      if (fresh.status === "SUCCESSFUL") {
        return { payment: toPaymentView(fresh), alreadyProcessed: true };
      }
      let updatedPayment: Payment;
      try {
        updatedPayment = await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "SUCCESSFUL",
            providerTransactionId,
            processedAt: new Date(),
            failureReason: null,
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new AppError(
            "This provider transaction has already been recorded against another payment",
            409,
            "DUPLICATE_TRANSACTION",
          );
        }
        throw error;
      }
      const freshOrder = await tx.order.findUniqueOrThrow({ where: { id: order.id } });
      const amount = Number(payment.amount);
      const newPaid = roundMoney(Number(freshOrder.amountPaid) + amount);
      const grand = Number(freshOrder.grandTotal);

      if (freshOrder.status === "CANCELLED") {
        await tx.order.update({ where: { id: freshOrder.id }, data: { amountPaid: newPaid } });
        await createRefund(
          {
            orderId: freshOrder.id,
            paymentId: payment.id,
            amount,
            reason: `Payment received after order cancellation (${payment.reference})`,
            destination: "Refund to payer",
            requestedById: input.actorId ?? null,
          },
          tx,
        );
        return { payment: toPaymentView(updatedPayment), latePayment: true };
      }

      if (newPaid > grand + 0.01) {
        const excess = roundMoney(newPaid - grand);
        await tx.order.update({ where: { id: freshOrder.id }, data: { amountPaid: newPaid } });
        await createRefund(
          {
            orderId: freshOrder.id,
            paymentId: payment.id,
            amount: excess,
            reason: `Overpayment on ${payment.reference}`,
            destination: "Refund to payer",
            requestedById: input.actorId ?? null,
          },
          tx,
        );
      }

      if (freshOrder.status === "PENDING" || freshOrder.status === "AWAITING_PAYMENT") {
        await tx.order.update({
          where: { id: freshOrder.id },
          data: {
            status: "CONFIRMED",
            paymentStatus: "SUCCESSFUL",
            amountPaid: newPaid,
            confirmedAt: new Date(),
          },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId: freshOrder.id,
            fromStatus: freshOrder.status,
            toStatus: "CONFIRMED",
            note: `Payment ${payment.reference} confirmed (${providerTransactionId})`,
            changedById: input.actorId ?? null,
          },
        });
        await tx.sellerOrder.updateMany({
          where: { orderId: freshOrder.id, status: { in: ["PENDING", "AWAITING_PAYMENT"] } },
          data: { status: "CONFIRMED" },
        });
        return { payment: toPaymentView(updatedPayment), orderConfirmed: true };
      }

      await tx.order.update({
        where: { id: freshOrder.id },
        data: { paymentStatus: "SUCCESSFUL", amountPaid: newPaid },
      });
      return { payment: toPaymentView(updatedPayment) };
    });
  } catch (error) {
    if (error instanceof AppError && error.code === "DUPLICATE_TRANSACTION") {
      const existing = await prisma.payment.findFirst({ where: { providerTransactionId } });
      if (existing && existing.id !== payment.id) {
        const flagged = await prisma.refund.findFirst({
          where: { orderId: order.id, reason: { contains: providerTransactionId }, status: { in: ["REQUESTED", "APPROVED", "PROCESSING"] } },
        });
        if (!flagged) {
          await createRefund({
            orderId: order.id,
            paymentId: payment.id,
            amount: Number(payment.amount),
            reason: `Duplicate transaction ${providerTransactionId}`,
            destination: "Refund to payer",
            requestedById: input.actorId ?? null,
          });
        }
        return { payment: toPaymentView(payment), duplicate: true, flaggedForRefund: true };
      }
    }
    throw error;
  }

  if (!result.alreadyProcessed) {
    await writeAudit({
      userId: input.actorId ?? undefined,
      action: "payment_confirmed",
      entityType: "Payment",
      entityId: payment.id,
      metadata: { reference: payment.reference, orderNumber: order.orderNumber, providerTransactionId },
    });
    await notify({
      userId: order.userId,
      email: order.email,
      phone: order.phone,
      category: "orderUpdates",
      type: "PAYMENT_CONFIRMED",
      title: result.latePayment ? "Payment received — refund queued" : "Payment confirmed",
      body: result.latePayment
        ? `We received your payment for order ${order.orderNumber} after it was cancelled. A refund has been queued.`
        : `We have received your payment of ${Number(payment.amount).toLocaleString()} ${payment.currency} for order ${order.orderNumber}.`,
      data: { orderId: order.id, orderNumber: order.orderNumber, reference: payment.reference },
    });
    if (result.orderConfirmed) {
      await notify({
        userId: order.userId,
        email: order.email,
        phone: order.phone,
        category: "orderUpdates",
        type: "ORDER_CONFIRMED",
        title: "Order confirmed",
        body: `Your order ${order.orderNumber} is confirmed and will be prepared for delivery.`,
        data: { orderId: order.id, orderNumber: order.orderNumber },
      });
    }
  }
  return result;
}

export async function devSimulatePayment(reference: string) {
  if (!config.exposeDevCodes) {
    throw new AppError("Simulated payments are disabled", 403, "SIMULATION_DISABLED");
  }
  const payment = await prisma.payment.findUnique({ where: { reference } });
  if (!payment) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  return applyPaymentResult({
    reference,
    status: "SUCCESSFUL",
    providerTransactionId: payment.providerTransactionId ?? `DEV-${payment.reference}`,
    actorId: null,
  });
}

export async function verifyPaymentManually(
  paymentId: string,
  action: "confirm" | "reject",
  actorId: string,
  note?: string | null,
) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { order: { select: { id: true, orderNumber: true } } },
  });
  if (!payment) throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  if (payment.status === "SUCCESSFUL" || payment.status === "REFUNDED") {
    return { payment: toPaymentView(payment), alreadyProcessed: true };
  }
  if (action === "confirm") {
    return applyPaymentResult({
      reference: payment.reference,
      status: "SUCCESSFUL",
      providerTransactionId: payment.providerTransactionId ?? `MANUAL-${payment.reference}`,
      actorId,
    });
  }
  return applyPaymentResult({
    reference: payment.reference,
    status: "FAILED",
    reason: note || "Rejected by finance",
    actorId,
  });
}

export async function listPaymentsAdmin(options: {
  status?: PaymentStatus;
  method?: PaymentMethod;
  search?: string;
} = {}) {
  const where: Prisma.PaymentWhereInput = {
    ...(options.status ? { status: options.status } : {}),
    ...(options.method ? { method: options.method } : {}),
  };
  if (options.search) {
    where.OR = [
      { reference: { contains: options.search, mode: "insensitive" } },
      { providerTransactionId: { contains: options.search, mode: "insensitive" } },
      { order: { orderNumber: { contains: options.search, mode: "insensitive" } } },
      { order: { customerName: { contains: options.search, mode: "insensitive" } } },
    ];
  }
  const payments = await prisma.payment.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      order: {
        select: { id: true, orderNumber: true, customerName: true, email: true, phone: true, status: true, grandTotal: true },
      },
    },
  });
  return payments.map((p) => ({
    ...toPaymentView(p),
    orderNumber: p.order.orderNumber,
    customerName: p.order.customerName,
    email: p.order.email,
    phone: p.order.phone,
    orderStatus: p.order.status,
    orderGrandTotal: Number(p.order.grandTotal),
  }));
}

/**
 * Called when a cash-on-delivery order is handed over. Records the amount
 * received and the collecting rider identity.
 */
export async function markCodCollected(
  tx: Prisma.TransactionClient,
  order: { id: string; grandTotal: Prisma.Decimal; currency: string; customerName: string; phone: string },
  riderName: string,
  amount?: number | null,
) {
  const expected = Number(order.grandTotal);
  const received = amount ?? expected;
  if (Math.abs(received - expected) > 0.01) {
    throw new AppError(
      `Cash received (${received.toFixed(2)}) must match the order total (${expected.toFixed(2)})`,
      422,
      "CASH_SHORTFALL",
    );
  }
  const existing = await tx.payment.findFirst({
    where: { orderId: order.id, method: "CASH_ON_DELIVERY" },
    orderBy: { createdAt: "desc" },
  });
  if (existing) {
    return tx.payment.update({
      where: { id: existing.id },
      data: {
        status: "SUCCESSFUL",
        amount: received,
        providerTransactionId: existing.providerTransactionId ?? `COD-${existing.reference}`,
        processedAt: new Date(),
        failureReason: null,
      },
    });
  }
  return tx.payment.create({
    data: {
      orderId: order.id,
      reference: newReference("COD"),
      provider: "cod",
      method: "CASH_ON_DELIVERY",
      amount: received,
      currency: order.currency,
      status: "SUCCESSFUL",
      providerTransactionId: `COD-${order.id}-${Date.now()}`,
      payerName: order.customerName,
      payerPhone: order.phone,
      processedAt: new Date(),
    },
  });
}
