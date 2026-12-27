export type PricedLine = {
  unitPrice: number;
  quantity: number;
  available: boolean;
};

export type CouponRule = {
  code: string;
  type: "PERCENT" | "FIXED";
  value: number;
  minSubtotal?: number | null;
  maxDiscount?: number | null;
  /** When a coupon is restricted to certain products/categories, the discount only applies to this amount. */
  applicableSubtotal?: number | null;
};

export type CartTotals = {
  itemCount: number;
  subtotal: number;
  catalogSavings: number;
  couponDiscount: number;
  tax: number;
  deliveryFee: number;
  grandTotal: number;
  couponCode: string | null;
};

const MAX_QUANTITY = 99;
export const MAX_LINE_QUANTITY = MAX_QUANTITY;

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isValidQuantity(quantity: unknown, max = MAX_LINE_QUANTITY): boolean {
  return (
    typeof quantity === "number" &&
    Number.isInteger(quantity) &&
    quantity >= 1 &&
    quantity <= max
  );
}

export function computeCouponDiscount(subtotal: number, coupon?: CouponRule | null): number {
  if (!coupon) return 0;
  if (coupon.minSubtotal && subtotal < coupon.minSubtotal) return 0;
  const base =
    coupon.applicableSubtotal !== null && coupon.applicableSubtotal !== undefined
      ? Math.min(subtotal, Math.max(0, coupon.applicableSubtotal))
      : subtotal;
  let discount =
    coupon.type === "PERCENT" ? base * (coupon.value / 100) : coupon.value;
  if (coupon.maxDiscount && coupon.maxDiscount > 0) {
    discount = Math.min(discount, coupon.maxDiscount);
  }
  discount = Math.min(discount, base);
  return roundMoney(Math.max(0, discount));
}

export function calculateTotals(
  lines: PricedLine[],
  options: {
    coupon?: CouponRule | null;
    taxRateBps?: number;
    deliveryFee?: number;
    savings?: number;
  } = {},
): CartTotals {
  const available = lines.filter((line) => line.available);
  const subtotal = roundMoney(
    available.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
  );
  const itemCount = available.reduce((sum, line) => sum + line.quantity, 0);
  const couponDiscount = computeCouponDiscount(subtotal, options.coupon);
  const taxable = Math.max(0, subtotal - couponDiscount);
  const tax = roundMoney((taxable * (options.taxRateBps ?? 0)) / 10000);
  const deliveryFee = roundMoney(Math.max(0, options.deliveryFee ?? 0));
  const grandTotal = roundMoney(taxable + tax + deliveryFee);
  return {
    itemCount,
    subtotal,
    catalogSavings: roundMoney(Math.max(0, options.savings ?? 0)),
    couponDiscount,
    tax,
    deliveryFee,
    grandTotal,
    couponCode: couponDiscount > 0 ? (options.coupon?.code ?? null) : null,
  };
}
