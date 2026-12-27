import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/http";
import { generateToken } from "@/lib/auth/crypto";
import { availabilityLabel, maxPurchasableQuantity } from "@/lib/services/catalog";
import { addItem as addCartItem } from "@/lib/services/cart";

export const wishlistCreateSchema = z.object({
  name: z.string().trim().min(1, "Give the wishlist a name").max(60),
  isDefault: z.boolean().optional().default(false),
});

export const wishlistUpdateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  isDefault: z.boolean().optional(),
});

const productInclude = {
  images: { orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }], take: 1 },
  brand: { select: { id: true, name: true, slug: true } },
  category: { select: { id: true, name: true, slug: true } },
  variants: { where: { isActive: true } },
} satisfies Prisma.ProductInclude;

type WishlistProduct = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

function serializeWishlistProduct(product: WishlistProduct) {
  const totalStock = product.variants.reduce((sum, v) => sum + v.stockQuantity, 0);
  const price = Number(product.price);
  const discountPrice = product.discountPrice ? Number(product.discountPrice) : null;
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    price,
    discountPrice,
    currentPrice: Number(product.currentPrice),
    currency: product.currency,
    status: product.status,
    ratingAvg: Number(product.ratingAvg),
    ratingCount: product.ratingCount,
    image: product.images[0] ? { url: product.images[0].url, alt: product.images[0].alt } : null,
    brand: product.brand,
    category: product.category,
    inStock: totalStock > 0,
    totalStock,
    availability: availabilityLabel(totalStock),
  };
}

async function ensureDefaultWishlist(userId: string) {
  let wishlist = await prisma.wishlist.findFirst({
    where: { userId, isDefault: true },
    orderBy: { createdAt: "asc" },
  });
  if (wishlist) return wishlist;
  wishlist = await prisma.wishlist.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
  if (wishlist) {
    return prisma.wishlist.update({
      where: { id: wishlist.id },
      data: { isDefault: true },
    });
  }
  return prisma.wishlist.create({
    data: { userId, name: "Favorites", isDefault: true },
  });
}

async function getOwnedWishlist(userId: string, wishlistId: string) {
  const wishlist = await prisma.wishlist.findFirst({
    where: { id: wishlistId, userId },
  });
  if (!wishlist) throw new AppError("Wishlist not found", 404, "WISHLIST_NOT_FOUND");
  return wishlist;
}

export async function listWishlists(userId: string) {
  await ensureDefaultWishlist(userId);
  const wishlists = await prisma.wishlist.findMany({
    where: { userId },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    include: {
      items: {
        orderBy: { createdAt: "desc" },
        include: { product: { include: productInclude } },
      },
    },
  });
  return wishlists.map((w) => ({
    id: w.id,
    name: w.name,
    isDefault: w.isDefault,
    sharingEnabled: w.sharingEnabled,
    shareToken: w.sharingEnabled ? w.shareToken : null,
    shareUrl: w.sharingEnabled && w.shareToken ? `/wishlists/shared/${w.shareToken}` : null,
    itemCount: w.items.length,
    items: w.items.map((item) => ({
      id: item.id,
      addedAt: item.createdAt,
      variantId: item.variantId,
      product: serializeWishlistProduct(item.product),
    })),
    createdAt: w.createdAt,
  }));
}

export async function createWishlist(
  userId: string,
  input: z.infer<typeof wishlistCreateSchema>,
) {
  const clash = await prisma.wishlist.findUnique({
    where: { userId_name: { userId, name: input.name } },
  });
  if (clash) {
    throw new AppError("You already have a wishlist with that name", 409, "WISHLIST_NAME_IN_USE");
  }
  return prisma.$transaction(async (tx) => {
    if (input.isDefault) {
      await tx.wishlist.updateMany({ where: { userId }, data: { isDefault: false } });
    }
    return tx.wishlist.create({
      data: { userId, name: input.name, isDefault: input.isDefault },
    });
  });
}

export async function updateWishlist(
  userId: string,
  wishlistId: string,
  input: z.infer<typeof wishlistUpdateSchema>,
) {
  const existing = await getOwnedWishlist(userId, wishlistId);
  if (input.name !== undefined && input.name !== existing.name) {
    const clash = await prisma.wishlist.findUnique({
      where: { userId_name: { userId, name: input.name } },
    });
    if (clash) {
      throw new AppError("You already have a wishlist with that name", 409, "WISHLIST_NAME_IN_USE");
    }
  }
  return prisma.$transaction(async (tx) => {
    if (input.isDefault === true) {
      await tx.wishlist.updateMany({
        where: { userId },
        data: { isDefault: false },
      });
    }
    return tx.wishlist.update({
      where: { id: wishlistId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
      },
    });
  });
}

export async function deleteWishlist(userId: string, wishlistId: string) {
  const existing = await getOwnedWishlist(userId, wishlistId);
  await prisma.$transaction(async (tx) => {
    await tx.wishlist.delete({ where: { id: wishlistId } });
    if (existing.isDefault) {
      const next = await tx.wishlist.findFirst({
        where: { userId },
        orderBy: { createdAt: "asc" },
      });
      if (next) {
        await tx.wishlist.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    }
  });
  return { message: "Wishlist deleted" };
}

export async function addToWishlist(
  userId: string,
  wishlistId: string,
  input: { productId: string; variantId?: string | null },
) {
  await getOwnedWishlist(userId, wishlistId);
  const product = await prisma.product.findFirst({
    where: { id: input.productId, status: "ACTIVE" },
  });
  if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
  if (input.variantId) {
    const variant = await prisma.productVariant.findFirst({
      where: { id: input.variantId, productId: product.id, isActive: true },
    });
    if (!variant) throw new AppError("Product variant not found", 404, "VARIANT_NOT_FOUND");
  }
  const item = await prisma.wishlistItem.upsert({
    where: { wishlistId_productId: { wishlistId, productId: product.id } },
    update: input.variantId ? { variantId: input.variantId } : {},
    create: {
      wishlistId,
      productId: product.id,
      variantId: input.variantId ?? null,
    },
  });
  return { id: item.id, productId: item.productId, wishlistId: item.wishlistId, addedAt: item.createdAt };
}

export async function removeFromWishlist(
  userId: string,
  wishlistId: string,
  productId: string,
) {
  await getOwnedWishlist(userId, wishlistId);
  const item = await prisma.wishlistItem.findUnique({
    where: { wishlistId_productId: { wishlistId, productId } },
  });
  if (!item) throw new AppError("Item not found in wishlist", 404, "WISHLIST_ITEM_NOT_FOUND");
  await prisma.wishlistItem.delete({ where: { id: item.id } });
  return { message: "Removed from wishlist" };
}

export async function moveWishlistItemToCart(
  userId: string,
  wishlistId: string,
  productId: string,
) {
  await getOwnedWishlist(userId, wishlistId);
  const item = await prisma.wishlistItem.findUnique({
    where: { wishlistId_productId: { wishlistId, productId } },
    include: {
      product: {
        include: { variants: { where: { isActive: true }, orderBy: { id: "asc" } } },
      },
    },
  });
  if (!item) throw new AppError("Item not found in wishlist", 404, "WISHLIST_ITEM_NOT_FOUND");
  if (item.product.status !== "ACTIVE") {
    throw new AppError("This product is no longer available", 409, "PRODUCT_UNAVAILABLE");
  }
  const inStock = item.product.variants.filter((v) => v.stockQuantity > 0);
  if (inStock.length === 0) {
    throw new AppError("This product is out of stock", 409, "OUT_OF_STOCK");
  }
  const preferred =
    inStock.find((v) => v.id === item.variantId) ??
    [...inStock].sort(
      (a, b) => maxPurchasableQuantity(b.stockQuantity) - maxPurchasableQuantity(a.stockQuantity),
    )[0];
  const cartView = await addCartItem({ userId }, preferred.id, 1);
  await prisma.wishlistItem.delete({ where: { id: item.id } });
  return { cart: cartView, variantId: preferred.id };
}

export async function setWishlistSharing(
  userId: string,
  wishlistId: string,
  enabled: boolean,
) {
  await getOwnedWishlist(userId, wishlistId);
  if (enabled) {
    const updated = await prisma.wishlist.update({
      where: { id: wishlistId },
      data: { sharingEnabled: true, shareToken: generateToken() },
      select: { sharingEnabled: true, shareToken: true },
    });
    return {
      sharingEnabled: true,
      shareToken: updated.shareToken,
      shareUrl: `/wishlists/shared/${updated.shareToken}`,
    };
  }
  await prisma.wishlist.update({
    where: { id: wishlistId },
    data: { sharingEnabled: false, shareToken: null },
  });
  return { sharingEnabled: false, shareToken: null, shareUrl: null };
}

export async function getSharedWishlist(token: string) {
  const wishlist = await prisma.wishlist.findFirst({
    where: { shareToken: token, sharingEnabled: true },
    include: {
      items: {
        orderBy: { createdAt: "desc" },
        include: { product: { include: productInclude } },
      },
      user: { select: { fullName: true } },
    },
  });
  if (!wishlist) throw new AppError("This shared wishlist is not available", 404, "WISHLIST_NOT_FOUND");
  return {
    name: wishlist.name,
    sharedBy: wishlist.user.fullName.split(" ")[0],
    items: wishlist.items
      .filter((item) => item.product.status === "ACTIVE")
      .map((item) => ({
        id: item.id,
        addedAt: item.createdAt,
        product: serializeWishlistProduct(item.product),
      })),
    updatedAt: wishlist.updatedAt,
  };
}

export async function toggleDefaultWishlist(
  userId: string,
  productId: string,
  variantId?: string | null,
) {
  const wishlist = await ensureDefaultWishlist(userId);
  const existing = await prisma.wishlistItem.findUnique({
    where: { wishlistId_productId: { wishlistId: wishlist.id, productId } },
  });
  if (existing) {
    await prisma.wishlistItem.delete({ where: { id: existing.id } });
    return { wishlisted: false, wishlistId: wishlist.id, productId };
  }
  await addToWishlist(userId, wishlist.id, { productId, variantId });
  return { wishlisted: true, wishlistId: wishlist.id, productId };
}

export async function isProductWishlisted(userId: string, productId: string) {
  const count = await prisma.wishlistItem.count({
    where: { productId, wishlist: { userId } },
  });
  return count > 0;
}

// ---------------------------------------------------------------- Wishlist alerts (FR-9.2)

export async function notifyWishlistPriceDrop(
  productId: string,
  oldPrice: number,
  newPrice: number,
) {
  if (newPrice >= oldPrice) return;
  const { notify } = await import("@/lib/services/notifications");
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, name: true, slug: true, currency: true },
  });
  if (!product) return;
  const items = await prisma.wishlistItem.findMany({
    where: { productId },
    select: { wishlist: { select: { userId: true } } },
  });
  const userIds = Array.from(new Set(items.map((i) => i.wishlist.userId)));
  await Promise.all(
    userIds.map((userId) =>
      notify({
        userId,
        category: "wishlistAlerts",
        type: "WISHLIST_PRICE_DROP",
        title: "Price drop on a wishlist item",
        body: `${product.name} is now ${product.currency} ${newPrice.toLocaleString()} (was ${product.currency} ${oldPrice.toLocaleString()}).`,
        data: { productId: product.id, productSlug: product.slug, url: `/products/${product.slug}` },
      }),
    ),
  );
}

export async function notifyWishlistBackInStock(variantId: string) {
  const { notify } = await import("@/lib/services/notifications");
  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    select: { id: true, productId: true, product: { select: { id: true, name: true, slug: true } } },
  });
  if (!variant) return;
  const items = await prisma.wishlistItem.findMany({
    where: {
      OR: [{ variantId }, { productId: variant.productId, variantId: null }],
    },
    select: { wishlist: { select: { userId: true } } },
  });
  const userIds = Array.from(new Set(items.map((i) => i.wishlist.userId)));
  await Promise.all(
    userIds.map((userId) =>
      notify({
        userId,
        category: "wishlistAlerts",
        type: "WISHLIST_BACK_IN_STOCK",
        title: "Wishlist item is back in stock",
        body: `${variant.product.name} is available again. Grab it before it sells out!`,
        data: {
          productId: variant.product.id,
          productSlug: variant.product.slug,
          url: `/products/${variant.product.slug}`,
        },
      }),
    ),
  );
}
