import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeDeliveryFee,
  deliveryWindow,
  matchZone,
  normaliseDistrict,
} from "../src/lib/delivery.ts";

test("computeDeliveryFee applies base fee, weight fee and free threshold", () => {
  assert.equal(computeDeliveryFee({ baseFee: 5000 }, { subtotal: 100000 }), 5000);
  assert.equal(
    computeDeliveryFee({ baseFee: 5000, freeThreshold: 200000 }, { subtotal: 250000 }),
    0,
  );
  assert.equal(
    computeDeliveryFee({ baseFee: 5000, freeThreshold: 200000 }, { subtotal: 150000 }),
    5000,
  );
  assert.equal(
    computeDeliveryFee(
      { baseFee: 5000, perKgFee: 1000 },
      { subtotal: 100000, weightGrams: 2400 },
    ),
    8000,
  );
  assert.equal(
    computeDeliveryFee({ baseFee: 5000, feeOverride: 3500 }, { subtotal: 10000 }),
    3500,
  );
  assert.equal(
    computeDeliveryFee({ baseFee: 5000, feeOverride: 0 }, { subtotal: 10000 }),
    0,
  );
});

test("matchZone normalises district names and ignores inactive zones", () => {
  const zones = [
    { name: "Central", districts: ["Kampala", "Wakiso"], isActive: true },
    { name: "East", districts: ["Jinja"], isActive: false },
  ];
  assert.equal(matchZone("  kampala ", zones)?.name, "Central");
  assert.equal(matchZone("WAKISO", zones)?.name, "Central");
  assert.equal(matchZone("Jinja", zones), null);
  assert.equal(matchZone("Gulu", zones), null);
  assert.equal(matchZone("   ", zones), null);
});

test("normaliseDistrict trims and collapses spaces", () => {
  assert.equal(normaliseDistrict("  Kampala  Central "), "kampala central");
});

test("deliveryWindow returns earliest and latest dates", () => {
  const now = new Date("2026-12-26T00:00:00.000Z");
  const window = deliveryWindow(now, 1, 3);
  assert.equal(window.earliest.toISOString(), "2026-12-27T00:00:00.000Z");
  assert.equal(window.latest.toISOString(), "2026-12-29T00:00:00.000Z");
  const zero = deliveryWindow(now, -2, -1);
  assert.equal(zero.earliest.toISOString(), now.toISOString());
  assert.equal(zero.latest.toISOString(), now.toISOString());
});
