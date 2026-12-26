import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canTransition,
  computeRefundableAmount,
  isCustomerCancellable,
  isStaffCancellable,
  orderStatusAfterRefund,
  returnWindowExpired,
} from "../src/lib/orders.ts";

test("order status transitions follow the FRS state machine", () => {
  assert.equal(canTransition("PENDING", "CONFIRMED"), true);
  assert.equal(canTransition("PENDING", "AWAITING_PAYMENT"), true);
  assert.equal(canTransition("CONFIRMED", "PROCESSING"), true);
  assert.equal(canTransition("PACKED", "DISPATCHED"), true);
  assert.equal(canTransition("OUT_FOR_DELIVERY", "DELIVERED"), true);
  assert.equal(canTransition("OUT_FOR_DELIVERY", "DELIVERY_FAILED"), true);
  assert.equal(canTransition("DELIVERED", "COMPLETED"), true);
  assert.equal(canTransition("DELIVERED", "RETURN_REQUESTED"), true);
  assert.equal(canTransition("RETURN_REQUESTED", "RETURNED"), true);
  assert.equal(canTransition("RETURNED", "REFUNDED"), true);
  assert.equal(canTransition("CANCELLED", "REFUNDED"), true);
  assert.equal(canTransition("REFUNDED", "CONFIRMED"), false);
  assert.equal(canTransition("PENDING", "DELIVERED"), false);
  assert.equal(canTransition("DELIVERED", "CANCELLED"), false);
  assert.equal(canTransition("COMPLETED", "CANCELLED"), false);
});

test("cancellation rules differ for customers and staff", () => {
  assert.equal(isCustomerCancellable("PENDING"), true);
  assert.equal(isCustomerCancellable("AWAITING_PAYMENT"), true);
  assert.equal(isCustomerCancellable("CONFIRMED"), false);
  assert.equal(isStaffCancellable("CONFIRMED"), true);
  assert.equal(isStaffCancellable("PROCESSING"), true);
  assert.equal(isStaffCancellable("PACKED"), true);
  assert.equal(isStaffCancellable("DISPATCHED"), false);
  assert.equal(isStaffCancellable("DELIVERED"), false);
});

test("refundable amount never exceeds money paid minus earlier refunds", () => {
  assert.equal(
    computeRefundableAmount({ amountPaid: 100000, refundedTotal: 0, requested: 40000 }),
    40000,
  );
  assert.equal(
    computeRefundableAmount({ amountPaid: 100000, refundedTotal: 70000, requested: 50000 }),
    30000,
  );
  assert.equal(
    computeRefundableAmount({ amountPaid: 0, refundedTotal: 0, requested: 50000 }),
    0,
  );
  assert.equal(
    computeRefundableAmount({ amountPaid: 100000, refundedTotal: 100000, requested: 1 }),
    0,
  );
});

test("order status after refund distinguishes full and partial refunds", () => {
  assert.equal(orderStatusAfterRefund(0, 100000), null);
  assert.equal(orderStatusAfterRefund(50000, 100000), "PARTIALLY_REFUNDED");
  assert.equal(orderStatusAfterRefund(100000, 100000), "REFUNDED");
  assert.equal(orderStatusAfterRefund(120000, 100000), "REFUNDED");
});

test("return window expiry is checked against delivery date", () => {
  const delivered = new Date("2026-12-20T12:00:00.000Z");
  const within = new Date("2026-12-26T12:00:00.000Z");
  const after = new Date("2026-12-28T12:00:00.000Z");
  assert.equal(returnWindowExpired(delivered, 7, within), false);
  assert.equal(returnWindowExpired(delivered, 7, after), true);
  assert.equal(returnWindowExpired(null, 7, within), true);
});
