import { createHash, timingSafeEqual } from "node:crypto";

function roundMoney(value: number): number { return Math.round((value + Number.EPSILON) * 100) / 100; }

export type DeliveryFeeRule = {
  baseFee: number;
  perKgFee?: number | null;
  freeThreshold?: number | null;
  feeOverride?: number | null;
};

export function computeDeliveryFee(
  rule: DeliveryFeeRule,
  context: { subtotal: number; weightGrams?: number | null },
): number {
  if (rule.feeOverride !== null && rule.feeOverride !== undefined) {
    return roundMoney(Math.max(0, rule.feeOverride));
  }
  if (
    rule.freeThreshold !== null &&
    rule.freeThreshold !== undefined &&
    rule.freeThreshold > 0 &&
    context.subtotal >= rule.freeThreshold
  ) {
    return 0;
  }
  let fee = rule.baseFee;
  if (rule.perKgFee && rule.perKgFee > 0) {
    const grams = Math.max(0, context.weightGrams ?? 0);
    const kg = Math.ceil(grams / 1000);
    fee += kg * rule.perKgFee;
  }
  return roundMoney(Math.max(0, fee));
}

export function normaliseDistrict(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, " ");
}

export function matchZone<T extends { districts: string[]; isActive?: boolean }>(
  district: string,
  zones: T[],
): T | null {
  const target = normaliseDistrict(district);
  if (!target) return null;
  return (
    zones.find(
      (zone) =>
        (zone.isActive ?? true) &&
        zone.districts.some((d) => normaliseDistrict(d) === target),
    ) ?? null
  );
}

export function deliveryWindow(
  now: Date,
  minDays: number,
  maxDays: number,
): { earliest: Date; latest: Date } {
  const day = 24 * 60 * 60 * 1000;
  const min = Math.max(0, Math.min(minDays, maxDays));
  const max = Math.max(min, maxDays);
  return {
    earliest: new Date(now.getTime() + min * day),
    latest: new Date(now.getTime() + max * day),
  };
}

export function deliveryStatusLabel(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}


export function generateDeliveryProofCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function hashDeliveryProofCode(code: string): string {
  return createHash("sha256").update(`delivery-proof:${code.trim()}`).digest("hex");
}

export function verifyDeliveryProofCode(code: string, hash: string | null | undefined): boolean {
  if (!hash) return true;
  const candidate = Buffer.from(hashDeliveryProofCode(code));
  const expected = Buffer.from(hash);
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
