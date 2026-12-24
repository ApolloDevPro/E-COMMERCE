import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calculateTotals,
  computeCouponDiscount,
  isValidQuantity,
  MAX_LINE_QUANTITY,
  roundMoney,
} from "../src/lib/pricing.ts";

test("roundMoney rounds to two decimals", () => {
  assert.equal(roundMoney(10.005), 10.01);
  assert.equal(roundMoney(0.1 + 0.2), 0.3);
  assert.equal(roundMoney(-5), -5);
});

test("isValidQuantity accepts whole numbers within range only", () => {
  assert.equal(isValidQuantity(1), true);
  assert.equal(isValidQuantity(MAX_LINE_QUANTITY), true);
  assert.equal(isValidQuantity(0), false);
  assert.equal(isValidQuantity(100), false);
  assert.equal(isValidQuantity(1.5), false);
  assert.equal(isValidQuantity("2"), false);
  assert.equal(isValidQuantity(null), false);
});

test("percentage coupon is capped and respects maxDiscount", () => {
  const coupon = { code: "WELCOME10", type: "PERCENT", value: 10, maxDiscount: 50000 };
  assert.equal(computeCouponDiscount(100000, coupon), 10000);
  assert.equal(computeCouponDiscount(1000000, coupon), 50000);
});

test("coupon requires minimum subtotal", () => {
  const coupon = { code: "SAVE20K", type: "FIXED", value: 20000, minSubtotal: 150000 };
  assert.equal(computeCouponDiscount(149999, coupon), 0);
  assert.equal(computeCouponDiscount(150000, coupon), 20000);
});

test("fixed coupon never exceeds subtotal", () => {
  assert.equal(computeCouponDiscount(15000, { code: "BIG", type: "FIXED", value: 20000 }), 15000);
  assert.equal(computeCouponDiscount(5000, null), 0);
});

test("calculateTotals excludes unavailable lines and computes totals", () => {
  const totals = calculateTotals(
    [
      { unitPrice: 50000, quantity: 2, available: true },
      { unitPrice: 30000, quantity: 1, available: true },
      { unitPrice: 99000, quantity: 5, available: false },
    ],
    {
      coupon: { code: "SAVE20K", type: "FIXED", value: 20000, minSubtotal: 150000 },
      taxRateBps: 1800,
      deliveryFee: 5000,
      savings: 7000,
    },
  );
  assert.equal(totals.itemCount, 3);
  assert.equal(totals.subtotal, 130000);
  assert.equal(totals.couponDiscount, 0);
  assert.equal(totals.tax, 23400);
  assert.equal(totals.deliveryFee, 5000);
  assert.equal(totals.grandTotal, 158400);
  assert.equal(totals.catalogSavings, 7000);
  assert.equal(totals.couponCode, null);
});

test("calculateTotals applies a valid coupon before tax", () => {
  const totals = calculateTotals(
    [{ unitPrice: 100000, quantity: 2, available: true }],
    {
      coupon: { code: "WELCOME10", type: "PERCENT", value: 10, maxDiscount: 50000 },
      taxRateBps: 1800,
    },
  );
  assert.equal(totals.subtotal, 200000);
  assert.equal(totals.couponDiscount, 20000);
  assert.equal(totals.tax, 32400);
  assert.equal(totals.grandTotal, 212400);
  assert.equal(totals.couponCode, "WELCOME10");
});
