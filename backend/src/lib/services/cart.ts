import { Prisma, type Cart, type CartItem } from "@prisma/client";
import { config } from "@/lib/config";
import { AppError } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import {
  calculateTotals,
  isValidQuantity,
  MAX_LINE_QUANTITY,
  roundMoney,
  type CouponRule,
  type PricedLine,
} from "@/lib/pricing";
import { availabilityLabel, maxPurchasableQuantity } from "@/lib/services/catalog";

export type CartOwner = {
  userId?: string | null;
  guestToken?: string | null;
};

const cartInclude = {
  items: {
    orderBy: { createdAt: "asc" as const },
    include: {
      variant: {
        include: {
          product: {
            include: {
              images: { orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }], take: 1 },
              category: { select: { name: true, slug: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.CartInclude;

type CartWithItems = Prisma.CartGetPayload<{ include: typeof cartInclude }>;
type CartItemWithVariant = CartWithItems["items"][number];

function requireOwner(owner: CartOwner): asserts owner is { userId?: string; guestToken?: string } {
  if (!owner.userId && !owner.guestToken) {
    throw new AppError("Cart session not found", 400, "CART_SESSION_REQUIRED");
  }
}

async function ensureCart(owner: CartOwner): Promise<Cart> {
  requireOwner(owner);
  if (owner.userId) {
    const existing = await prisma.cart.findUnique({ where: { userId: owner.userId } });
    if (existing) return existing;
    return prisma.cart.create({ data: { userId: owner.userId } });
  }
  const existing = await prisma.cart.findUnique({ where: { guestToken: owner.guestToken! } });
  if (existing) return existing;
  return prisma.cart.create({ data: { guestToken: owner.guestToken! } });
}

async function findCart(owner: CartOwner) {
  requireOwner(owner);
  if (owner.userId) {
    return prisma.cart.findUnique({ where: { userId: owner.userId }, include: cartInclude });
  }
  if (!owner.guestToken) return null;
  return prisma.cart.findUnique({ where: { guestToken: owner.guestToken }, include: cartInclude });
}

export type CartItemView = {
  id: string;
  state: "ACTIVE" | "SAVED_FOR_LATER";
  productId: string;
  categoryId: string;
  productName: string;
  productSlug: string;
  variantId: string;
  variantTitle: string;
  options: {
    size: string | null;
    color: string | null;
    model: string | null;
    material: string | null;
    storageCapacity: string | null;
  };
  sku: string;
  image: string | null;
  unitPrice: number;
  originalPrice: number;
  quantity: number;
  lineTotal: number;
  stockQuantity: number;
  maxQuantity: number;
  available: boolean;
  availability: "in_stock" | "low_stock" | "out_of_stock";
  stockWarning: string | null;
  availabilityMessage: string | null;
};

export type CartView = {
  id: string | null;
  items: CartItemView[];
  savedItems: CartItemView[];
  summary: ReturnType<typeof calculateTotals> & {
    couponMessage: string | null;
    hasIssues: boolean;
  };
  coupon: { code: string; valid: boolean; message: string | null } | null;
};

export type CouponValidation = {
  valid: boolean;
  message: string | null;
  coupon: CouponRule | null;
  id: string | null;
};

export type CouponLineContext = {
  productId: string;
  categoryId: string;
  lineTotal: number;
};

export async function validateCoupon(
  codeInput: string,
  subtotal: number,
  userId?: string | null,
  items?: CouponLineContext[],
): Promise<CouponValidation> {
  const code = codeInput.trim().toUpperCase();
  const invalid = (message: string): CouponValidation => ({
    valid: false,
    message,
    coupon: null,
    id: null,
  });
  if (!code) return invalid("Enter a coupon code");
  const coupon = await prisma.coupon.findUnique({ where: { code } });
  if (!coupon || !coupon.isActive) return invalid("This coupon code is not valid");
  const now = new Date();
  if (coupon.startsAt && coupon.startsAt.getTime() > now.getTime()) {
    return invalid("This coupon is not active yet");
  }
  if (coupon.endsAt && coupon.endsAt.getTime() < now.getTime()) {
    return invalid("This coupon has expired");
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return invalid("This coupon has reached its usage limit");
  }
  const minSubtotal = coupon.minSubtotal ? Number(coupon.minSubtotal) : null;
  if (minSubtotal !== null && subtotal < minSubtotal) {
    return invalid(`This coupon requires a minimum spend of ${minSubtotal.toFixed(2)}`);
  }
  if (coupon.perUserLimit !== null && userId) {
    const used = await prisma.couponRedemption.count({
      where: { couponId: coupon.id, userId },
    });
    if (used >= coupon.perUserLimit) {
      return invalid("You have already used this coupon the maximum number of times");
    }
  }
  if (coupon.allowedUserIds.length > 0) {
    if (!userId || !coupon.allowedUserIds.includes(userId)) {
      return invalid("This coupon is reserved for selected customers");
    }
  }
  if (coupon.firstOrderOnly) {
    if (!userId) return invalid("This coupon is only available to signed-in customers on their first order");
    const previousOrders = await prisma.order.count({
      where: { userId, status: { notIn: ["CANCELLED"] } },
    });
    if (previousOrders > 0) return invalid("This coupon is only valid on your first order");
  }
  const hasProductScope = coupon.applicableProductIds.length > 0;
  const hasCategoryScope = coupon.applicableCategoryIds.length > 0;
  let applicableSubtotal: number | null = null;
  if (hasProductScope || hasCategoryScope) {
    if (!items || items.length === 0) {
      return invalid("This coupon applies only to specific products or categories");
    }
    const eligible = items.filter(
      (line) =>
        (hasProductScope && coupon.applicableProductIds.includes(line.productId)) ||
        (hasCategoryScope && coupon.applicableCategoryIds.includes(line.categoryId)),
    );
    const eligibleTotal = eligible.reduce((sum, line) => sum + line.lineTotal, 0);
    if (eligibleTotal <= 0) {
      return invalid("This coupon does not apply to the items in your cart");
    }
    applicableSubtotal = Math.min(subtotal, eligibleTotal);
  }
  return {
    valid: true,
    message: null,
    id: coupon.id,
    coupon: {
      code: coupon.code,
      type: coupon.type,
      value: Number(coupon.value),
      minSubtotal,
      maxDiscount: coupon.maxDiscount ? Number(coupon.maxDiscount) : null,
      applicableSubtotal,
    },
  };
}

function buildItemView(item: CartItemWithVariant): CartItemView {
  const variant = item.variant;
  const product = variant.product;
  const active = product.status === "ACTIVE" && variant.isActive;
  const stock = variant.stockQuantity;
  const unitPrice = Number(variant.priceOverride ?? product.currentPrice);
  const originalPrice = Number(product.price);
  const maxQuantity = active ? maxPurchasableQuantity(stock) : 0;
  const available = active && stock > 0;
  let stockWarning: string | null = null;
  if (!active) {
    stockWarning = "This product is no longer available";
  } else if (stock <= 0) {
    stockWarning = "This item is out of stock";
  } else if (item.quantity > maxQuantity) {
    stockWarning = `Only ${maxQuantity} unit${maxQuantity === 1 ? "" : "s"} available`;
  }
  return {
    id: item.id,
    state: item.state,
    productId: product.id,
    categoryId: product.categoryId,
    productName: product.name,
    productSlug: product.slug,
    variantId: variant.id,
    variantTitle: variant.title,
    options: {
      size: variant.size,
      color: variant.color,
      model: variant.model,
      material: variant.material,
      storageCapacity: variant.storageCapacity,
    },
    sku: variant.sku,
    image: product.images[0]?.url ?? null,
    unitPrice,
    originalPrice,
    quantity: item.quantity,
    lineTotal: roundMoney(unitPrice * item.quantity),
    stockQuantity: stock,
    maxQuantity,
    available,
    availability: availabilityLabel(stock),
    stockWarning,
    availabilityMessage: active ? null : "Unavailable",
  };
}

async function buildCartView(cart: CartWithItems | null, owner: CartOwner): Promise<CartView> {
  if (!cart) {
    const empty = calculateTotals([], { taxRateBps: config.taxRateBps });
    return {
      id: null,
      items: [],
      savedItems: [],
      summary: { ...empty, couponMessage: null, hasIssues: false },
      coupon: null,
    };
  }

  const views = cart.items.map(buildItemView);
  const active = views.filter((v) => v.state === "ACTIVE");
  const saved = views.filter((v) => v.state === "SAVED_FOR_LATER");

  const lines: PricedLine[] = active.map((v) => ({
    unitPrice: v.unitPrice,
    quantity: v.quantity,
    available: v.available,
  }));
  const savings = active.reduce(
    (sum, v) =>
      v.available && v.originalPrice > v.unitPrice
        ? sum + (v.originalPrice - v.unitPrice) * v.quantity
        : sum,
    0,
  );
  const subtotal = roundMoney(
    lines.filter((l) => l.available).reduce((s, l) => s + l.unitPrice * l.quantity, 0),
  );

  let coupon: CartView["coupon"] = null;
  let appliedCoupon: CouponRule | null = null;
  let couponMessage: string | null = null;
  if (cart.couponCode) {
    const validation = await validateCoupon(
      cart.couponCode,
      subtotal,
      owner.userId,
      active
        .filter((v) => v.available)
        .map((v) => ({
          productId: v.productId,
          categoryId: v.categoryId,
          lineTotal: roundMoney(v.unitPrice * v.quantity),
        })),
    );
    if (validation.valid && validation.coupon) {
      appliedCoupon = validation.coupon;
      coupon = { code: cart.couponCode, valid: true, message: null };
    } else {
      couponMessage = validation.message;
      coupon = { code: cart.couponCode, valid: false, message: validation.message };
    }
  }

  const totals = calculateTotals(lines, {
    coupon: appliedCoupon,
    taxRateBps: config.taxRateBps,
    savings,
  });
  const hasIssues = active.some((v) => v.stockWarning !== null) || Boolean(couponMessage);

  return {
    id: cart.id,
    items: active,
    savedItems: saved,
    summary: { ...totals, couponMessage, hasIssues },
    coupon,
  };
}

export async function getCartView(owner: CartOwner): Promise<CartView> {
  if (!owner.userId && !owner.guestToken) {
    return buildCartView(null, owner);
  }
  const cart = await findCart(owner);
  return buildCartView(cart, owner);
}

export async function addItem(
  owner: CartOwner,
  variantId: string,
  quantity: unknown,
): Promise<CartView> {
  if (!isValidQuantity(quantity)) {
    throw new AppError(
      `Quantity must be a whole number between 1 and ${MAX_LINE_QUANTITY}`,
      422,
      "INVALID_QUANTITY",
    );
  }
  const cart = await ensureCart(owner);
  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    include: { product: { select: { status: true, name: true } } },
  });
  if (!variant || !variant.isActive || variant.product.status !== "ACTIVE") {
    throw new AppError("This product is not available", 409, "PRODUCT_UNAVAILABLE");
  }
  const stock = variant.stockQuantity;
  const maxQuantity = maxPurchasableQuantity(stock);
  if (maxQuantity <= 0) {
    throw new AppError("This item is out of stock", 409, "OUT_OF_STOCK");
  }

  const existing = await prisma.cartItem.findMany({
    where: { cartId: cart.id, variantId },
  });
  const activeItem = existing.find((i) => i.state === "ACTIVE");
  const savedItem = existing.find((i) => i.state === "SAVED_FOR_LATER");
  const qty = quantity as number;

  if (activeItem) {
    const combined = activeItem.quantity + qty;
    if (combined > maxQuantity) {
      throw new AppError(
        `Only ${maxQuantity} unit${maxQuantity === 1 ? "" : "s"} of ${variant.product.name} available`,
        409,
        "INSUFFICIENT_STOCK",
        { available: maxQuantity },
      );
    }
    await prisma.cartItem.update({
      where: { id: activeItem.id },
      data: { quantity: combined },
    });
  } else if (savedItem) {
    const combined = savedItem.quantity + qty;
    if (combined > maxQuantity) {
      throw new AppError(
        `Only ${maxQuantity} unit${maxQuantity === 1 ? "" : "s"} of ${variant.product.name} available`,
        409,
        "INSUFFICIENT_STOCK",
        { available: maxQuantity },
      );
    }
    await prisma.cartItem.update({
      where: { id: savedItem.id },
      data: { state: "ACTIVE", quantity: combined },
    });
  } else {
    if (qty > maxQuantity) {
      throw new AppError(
        `Only ${maxQuantity} unit${maxQuantity === 1 ? "" : "s"} of ${variant.product.name} available`,
        409,
        "INSUFFICIENT_STOCK",
        { available: maxQuantity },
      );
    }
    await prisma.cartItem.create({
      data: { cartId: cart.id, variantId, quantity: qty, state: "ACTIVE" },
    });
  }

  return getCartView(owner);
}

async function getOwnedItem(owner: CartOwner, itemId: string): Promise<
  CartItem & { cart: Cart; variant: { stockQuantity: number; isActive: boolean; product: { status: string; name: string } } }
> {
  const cart = await ensureCart(owner);
  const item = await prisma.cartItem.findFirst({
    where: { id: itemId, cartId: cart.id },
    include: {
      variant: {
        include: { product: { select: { status: true, name: true } } },
      },
      cart: true,
    },
  });
  if (!item) throw new AppError("Cart item not found", 404, "CART_ITEM_NOT_FOUND");
  return item;
}

export async function updateItem(
  owner: CartOwner,
  itemId: string,
  quantity: unknown,
): Promise<CartView> {
  if (!isValidQuantity(quantity)) {
    throw new AppError(
      `Quantity must be a whole number between 1 and ${MAX_LINE_QUANTITY}`,
      422,
      "INVALID_QUANTITY",
    );
  }
  const item = await getOwnedItem(owner, itemId);
  const qty = quantity as number;
  // Stock check applies to both ACTIVE and SAVED_FOR_LATER items so quantity
  // can never exceed what is actually purchasable.
  if (item.variant.product.status !== "ACTIVE" || !item.variant.isActive) {
    throw new AppError("This product is not available", 409, "PRODUCT_UNAVAILABLE");
  }
  const maxQuantity = maxPurchasableQuantity(item.variant.stockQuantity);
  if (qty > maxQuantity) {
    throw new AppError(
      maxQuantity <= 0
        ? "This item is out of stock"
        : `Only ${maxQuantity} unit${maxQuantity === 1 ? "" : "s"} available`,
      409,
      maxQuantity <= 0 ? "OUT_OF_STOCK" : "INSUFFICIENT_STOCK",
      { available: maxQuantity },
    );
  }
  await prisma.cartItem.update({ where: { id: item.id }, data: { quantity: qty } });
  return getCartView(owner);
}

export async function removeItem(owner: CartOwner, itemId: string): Promise<CartView> {
  await getOwnedItem(owner, itemId);
  await prisma.cartItem.delete({ where: { id: itemId } });
  return getCartView(owner);
}

export async function clearCart(owner: CartOwner): Promise<CartView> {
  requireOwner(owner);
  const cart = await prisma.cart.findUnique({
    where: owner.userId ? { userId: owner.userId } : { guestToken: owner.guestToken! },
  });
  if (cart) {
    await prisma.$transaction([
      prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
      prisma.cart.update({ where: { id: cart.id }, data: { couponCode: null } }),
    ]);
  }
  return getCartView(owner);
}

export async function saveForLater(owner: CartOwner, itemId: string): Promise<CartView> {
  const item = await getOwnedItem(owner, itemId);
  if (item.state === "SAVED_FOR_LATER") return getCartView(owner);
  const saved = await prisma.cartItem.findFirst({
    where: { cartId: item.cartId, variantId: item.variantId, state: "SAVED_FOR_LATER" },
  });
  if (saved) {
    const maxQuantity = item.variant.isActive && item.variant.product.status === "ACTIVE"
      ? maxPurchasableQuantity(item.variant.stockQuantity)
      : 0;
    const cap = Math.max(1, Math.min(maxQuantity, MAX_LINE_QUANTITY));
    await prisma.$transaction([
      prisma.cartItem.update({
        where: { id: saved.id },
        data: {
          quantity: Math.min(saved.quantity + item.quantity, cap),
        },
      }),
      prisma.cartItem.delete({ where: { id: item.id } }),
    ]);
  } else {
    await prisma.cartItem.update({
      where: { id: item.id },
      data: { state: "SAVED_FOR_LATER" },
    });
  }
  return getCartView(owner);
}

export async function moveToCart(owner: CartOwner, itemId: string): Promise<CartView> {
  const item = await getOwnedItem(owner, itemId);
  if (item.state === "ACTIVE") return getCartView(owner);
  if (item.variant.product.status !== "ACTIVE" || !item.variant.isActive) {
    throw new AppError("This product is not available", 409, "PRODUCT_UNAVAILABLE");
  }
  const maxQuantity = maxPurchasableQuantity(item.variant.stockQuantity);
  if (maxQuantity <= 0) {
    throw new AppError("This item is out of stock", 409, "OUT_OF_STOCK");
  }
  const active = await prisma.cartItem.findFirst({
    where: { cartId: item.cartId, variantId: item.variantId, state: "ACTIVE" },
  });
  if (active) {
    const combined = active.quantity + item.quantity;
    if (combined > maxQuantity) {
      throw new AppError(
        `Only ${maxQuantity} unit${maxQuantity === 1 ? "" : "s"} available`,
        409,
        "INSUFFICIENT_STOCK",
        { available: maxQuantity },
      );
    }
    await prisma.$transaction([
      prisma.cartItem.update({ where: { id: active.id }, data: { quantity: combined } }),
      prisma.cartItem.delete({ where: { id: item.id } }),
    ]);
  } else {
    if (item.quantity > maxQuantity) {
      throw new AppError(
        `Only ${maxQuantity} unit${maxQuantity === 1 ? "" : "s"} available`,
        409,
        "INSUFFICIENT_STOCK",
        { available: maxQuantity },
      );
    }
    await prisma.cartItem.update({
      where: { id: item.id },
      data: { state: "ACTIVE" },
    });
  }
  return getCartView(owner);
}

export async function applyCoupon(owner: CartOwner, codeInput: string): Promise<CartView> {
  requireOwner(owner);
  const view = await getCartView(owner);
  if (view.items.length === 0) {
    throw new AppError("Add an item to your cart before applying a coupon", 422, "CART_EMPTY");
  }
  const validation = await validateCoupon(
    codeInput,
    view.summary.subtotal,
    owner.userId,
    view.items
      .filter((v) => v.available)
      .map((v) => ({
        productId: v.productId,
        categoryId: v.categoryId,
        lineTotal: roundMoney(v.unitPrice * v.quantity),
      })),
  );
  if (!validation.valid || !validation.coupon) {
    throw new AppError(
      validation.message ?? "This coupon code is not valid",
      422,
      "COUPON_INVALID",
    );
  }
  const cart = await ensureCart(owner);
  await prisma.cart.update({
    where: { id: cart.id },
    data: { couponCode: validation.coupon.code },
  });
  return getCartView(owner);
}

export async function removeCoupon(owner: CartOwner): Promise<CartView> {
  requireOwner(owner);
  const cart = await prisma.cart.findUnique({
    where: owner.userId ? { userId: owner.userId } : { guestToken: owner.guestToken! },
  });
  if (cart) {
    await prisma.cart.update({ where: { id: cart.id }, data: { couponCode: null } });
  }
  return getCartView(owner);
}

export async function mergeGuestCartIntoUser(
  userId: string,
  guestToken: string | null | undefined,
): Promise<void> {
  if (!guestToken) return;
  const guestCart = await prisma.cart.findUnique({
    where: { guestToken },
    include: { items: true },
  });
  if (!guestCart) return;
  const userCart = await ensureCart({ userId });

  for (const guestItem of guestCart.items) {
    const variant = await prisma.productVariant.findUnique({
      where: { id: guestItem.variantId },
      include: { product: { select: { status: true } } },
    });
    if (!variant || !variant.isActive || variant.product.status !== "ACTIVE") continue;
    const maxQuantity = maxPurchasableQuantity(variant.stockQuantity);
    if (maxQuantity <= 0) continue;

    const existing = await prisma.cartItem.findFirst({
      where: { cartId: userCart.id, variantId: guestItem.variantId, state: guestItem.state },
    });
    if (existing) {
      const combined = Math.min(existing.quantity + guestItem.quantity, maxQuantity);
      await prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: combined },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: userCart.id,
          variantId: guestItem.variantId,
          quantity: Math.min(guestItem.quantity, maxQuantity),
          state: guestItem.state,
        },
      });
    }
  }

  if (!userCart.couponCode && guestCart.couponCode) {
    await prisma.cart.update({
      where: { id: userCart.id },
      data: { couponCode: guestCart.couponCode },
    });
  }
  await prisma.cart.delete({ where: { id: guestCart.id } });
}

export async function countCartItems(owner: CartOwner): Promise<number> {
  if (!owner.userId && !owner.guestToken) return 0;
  const cart = await prisma.cart.findUnique({
    where: owner.userId ? { userId: owner.userId } : { guestToken: owner.guestToken! },
    select: { items: { where: { state: "ACTIVE" }, select: { quantity: true } } },
  });
  return cart?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
}
