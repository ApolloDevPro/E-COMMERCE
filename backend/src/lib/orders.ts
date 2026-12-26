import type { OrderStatus } from "@prisma/client";
function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export const ORDER_STATUSES: OrderStatus[] = [
  "PENDING",
  "AWAITING_PAYMENT",
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
  "DISPATCHED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "COMPLETED",
  "DELIVERY_FAILED",
  "RETURN_REQUESTED",
  "RETURNED",
  "CANCELLED",
  "REFUNDED",
  "PARTIALLY_REFUNDED",
];

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["AWAITING_PAYMENT", "CONFIRMED", "CANCELLED"],
  AWAITING_PAYMENT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["PACKED", "CANCELLED"],
  PACKED: ["DISPATCHED", "CANCELLED"],
  DISPATCHED: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED", "DELIVERY_FAILED"],
  DELIVERY_FAILED: ["OUT_FOR_DELIVERY", "RETURNED"],
  DELIVERED: ["COMPLETED", "RETURN_REQUESTED"],
  COMPLETED: ["RETURN_REQUESTED"],
  RETURN_REQUESTED: ["RETURNED", "DELIVERED", "COMPLETED"],
  RETURNED: ["REFUNDED", "PARTIALLY_REFUNDED", "COMPLETED"],
  CANCELLED: ["REFUNDED", "PARTIALLY_REFUNDED"],
  REFUNDED: [],
  PARTIALLY_REFUNDED: ["REFUNDED"],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Statuses a customer may cancel themselves (before fulfilment starts). */
export const CUSTOMER_CANCELLABLE: OrderStatus[] = ["PENDING", "AWAITING_PAYMENT"];

export function isCustomerCancellable(status: OrderStatus): boolean {
  return CUSTOMER_CANCELLABLE.includes(status);
}

/** Statuses that can be cancelled by staff before dispatch. */
export const STAFF_CANCELLABLE: OrderStatus[] = [
  "PENDING",
  "AWAITING_PAYMENT",
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
];

export function isStaffCancellable(status: OrderStatus): boolean {
  return STAFF_CANCELLABLE.includes(status);
}

/** Order statuses that count as a confirmed sale in reports. */
export const SALE_STATUSES: OrderStatus[] = [
  "CONFIRMED",
  "PROCESSING",
  "PACKED",
  "DISPATCHED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "COMPLETED",
  "DELIVERY_FAILED",
  "RETURN_REQUESTED",
  "RETURNED",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
];

export const CANCELLED_STATUS: OrderStatus = "CANCELLED";

export function orderStatusAfterRefund(
  refundedTotal: number,
  grandTotal: number,
): "REFUNDED" | "PARTIALLY_REFUNDED" | null {
  if (refundedTotal <= 0) return null;
  if (refundedTotal >= grandTotal - 0.005) return "REFUNDED";
  return "PARTIALLY_REFUNDED";
}

export function computeRefundableAmount(input: {
  amountPaid: number;
  refundedTotal: number;
  requested: number;
}): number {
  const remaining = Math.max(0, roundMoney(input.amountPaid - input.refundedTotal));
  if (remaining <= 0) return 0;
  const requested = roundMoney(Math.max(0, input.requested));
  return roundMoney(Math.min(requested, remaining));
}

/** Returns true when the return window has expired for a delivered order. */
export function returnWindowExpired(
  deliveredAt: Date | null | undefined,
  windowDays: number,
  now: Date = new Date(),
): boolean {
  if (!deliveredAt) return true;
  const deadline = deliveredAt.getTime() + Math.max(0, windowDays) * 24 * 60 * 60 * 1000;
  return now.getTime() > deadline;
}

/**
 * Effective payment state for an order after a successful payment is applied.
 * COD payments stay PENDING until the rider collects the cash on delivery.
 */
export function paymentStatusForMethod(method: string): "PENDING" {
  return "PENDING";
}

export function isOnlinePaymentMethod(method: string): boolean {
  return method !== "CASH_ON_DELIVERY";
}

export function paymentMethodLabel(method: string): string {
  switch (method) {
    case "MTN_MOBILE_MONEY":
      return "MTN Mobile Money";
    case "AIRTEL_MONEY":
      return "Airtel Money";
    case "CARD":
      return "Visa / Mastercard";
    case "BANK_TRANSFER":
      return "Bank transfer";
    case "CASH_ON_DELIVERY":
      return "Cash on delivery";
    default:
      return method.replaceAll("_", " ");
  }
}

export function orderStatusLabel(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

