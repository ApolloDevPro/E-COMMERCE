import { z } from "zod";
import { Prisma, ProductStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/http";
import { invalidateCatalogCache } from "@/lib/cache";
import { slugSchema } from "@/lib/validation";
import { randomBytes } from "node:crypto";

// ---------------------------------------------------------------- helpers

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
}

export async function uniqueSlug(base: string): Promise<string> {
  const root = base || `item-${Date.now()}`;
  let candidate = root;
  for (let i = 0; i < 25; i += 1) {
    const exists = await prisma.product.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
    candidate = `${root}-${randomBytes(2).toString("hex")}`;
  }
  return `${root}-${Date.now().toString(36)}`;
}

export function effectivePrice(price: Prisma.Decimal, discountPrice: Prisma.Decimal | null) {
  if (discountPrice && discountPrice.lessThan(price)) return discountPrice;
  return price;
}

export function availabilityLabel(stock: number): "in_stock" | "low_stock" | "out_of_stock" {
  if (stock <= 0) return "out_of_stock";
  if (stock <= 5) return "low_stock";
  return "in_stock";
}

export function maxPurchasableQuantity(stock: number): number {
  return Math.min(stock, 99);
}

// ---------------------------------------------------------------- query schema

export const productQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(120).optional(),
  brand: z.string().trim().max(240).optional(),
  color: z.string().trim().max(120).optional(),
  size: z.string().trim().max(120).optional(),
  minPrice: z.coerce.number().nonnegative().optional(),
  maxPrice: z.coerce.number().nonnegative().optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  availability: z
    .enum(["in_stock", "low_stock", "out_of_stock"])
    .optional(),
  inStock: z
    .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0")])
    .optional(),
  hasDiscount: z
    .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0")])
    .optional(),
  sort: z
    .enum([
      "relevance",
      "price_asc",
      "price_desc",
      "newest",
      "best_selling",
      "top_rated",
      "popular",
    ])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(12),
  status: z.enum(["ACTIVE", "INACTIVE", "DRAFT", "ARCHIVED", "ALL"]).optional(),
});

export type ProductQuery = z.infer<typeof productQuerySchema>;

/** Damerau-free Levenshtein distance used for lightweight typo tolerance. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    const cur = [i];
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[n];
}

function tokenMatchesTypo(token: string, candidate: string): boolean {
  if (token.length < 3) return candidate.includes(token);
  if (candidate.includes(token)) return true;
  const maxDistance = token.length <= 5 ? 1 : 2;
  if (candidate.startsWith(token.slice(0, 2)) && editDistance(token, candidate.slice(0, token.length)) <= maxDistance) {
    return true;
  }
  const words = candidate.split(/[^a-z0-9]+/i).filter(Boolean);
  return words.some((word) => editDistance(token, word) <= maxDistance);
}

async function fuzzyProductIds(q: string): Promise<string[]> {
  const tokens = q
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length >= 3);
  if (tokens.length === 0) return [];
  const candidates = await prisma.product.findMany({
    where: { status: "ACTIVE", ...publicProductVisibility },
    select: { id: true, name: true, sku: true },
    take: 400,
  });
  const ids: string[] = [];
  for (const p of candidates) {
    const haystack = `${p.name} ${p.sku}`.toLowerCase();
    if (tokens.every((token) => tokenMatchesTypo(token, haystack))) {
      ids.push(p.id);
      if (ids.length >= 60) break;
    }
  }
  return ids;
}

function splitList(value?: string): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

async function resolveCategoryIds(slugOrId: string): Promise<string[]> {
  const category = await prisma.category.findFirst({
    where: { OR: [{ slug: slugOrId }, { id: slugOrId }] },
    select: { id: true },
  });
  if (!category) return [];

  // Load all categories once and walk the tree in memory — avoids N+1 queries.
  const allCategories = await prisma.category.findMany({
    select: { id: true, parentId: true },
  });

  const childrenOf = new Map<string, string[]>();
  for (const c of allCategories) {
    if (c.parentId) {
      const list = childrenOf.get(c.parentId) ?? [];
      list.push(c.id);
      childrenOf.set(c.parentId, list);
    }
  }

  const ids: string[] = [];
  const frontier = [category.id];
  while (frontier.length > 0) {
    const current = frontier.shift()!;
    ids.push(current);
    const children = childrenOf.get(current) ?? [];
    for (const child of children) {
      if (!ids.includes(child)) frontier.push(child);
    }
  }
  return ids;
}

export async function buildProductWhere(
  query: ProductQuery,
  options: { includeAllStatuses?: boolean } = {},
): Promise<Prisma.ProductWhereInput> {
  const and: Prisma.ProductWhereInput[] = [];

  // Public queries only ever see ACTIVE products from approved sellers (spec section 4-7, 21.3-06).
  if (!options.includeAllStatuses) {
    and.push({ status: "ACTIVE" }, publicProductVisibility);
  } else if (query.status && query.status !== "ALL") {
    and.push({ status: query.status as ProductStatus });
  }

  if (query.q) {
    const contains = { contains: query.q, mode: Prisma.QueryMode.insensitive } as const;
    const fuzzyIds = await fuzzyProductIds(query.q);
    and.push({
      OR: [
        { name: contains },
        { sku: contains },
        { description: contains },
        { brand: { name: contains } },
        { category: { name: contains } },
        ...(fuzzyIds.length > 0 ? [{ id: { in: fuzzyIds } }] : []),
      ],
    });
  }

  if (query.category) {
    const ids = await resolveCategoryIds(query.category);
    and.push({ categoryId: { in: ids.length > 0 ? ids : ["__none__"] } });
  }

  const brandSlugs = splitList(query.brand);
  if (brandSlugs.length > 0) {
    and.push({
      brand: { OR: brandSlugs.map((slug) => ({ slug })) },
    });
  }

  if (query.minPrice !== undefined) and.push({ currentPrice: { gte: query.minPrice } });
  if (query.maxPrice !== undefined) {
    if (query.minPrice !== undefined && query.maxPrice < query.minPrice) {
      throw new AppError("Maximum price cannot be lower than minimum price", 422, "INVALID_PRICE_RANGE");
    }
    and.push({ currentPrice: { lte: query.maxPrice } });
  }
  if (query.minRating !== undefined && query.minRating > 0) {
    and.push({ ratingAvg: { gte: query.minRating } });
  }
  if (query.hasDiscount === "true" || query.hasDiscount === "1") {
    and.push({ discountPrice: { not: null }, currentPrice: { lt: prisma.product.fields.price } });
  }

  const colors = splitList(query.color);
  const sizes = splitList(query.size);
  const variantFilters: Prisma.ProductVariantWhereInput = { isActive: true };
  if (colors.length > 0) {
    variantFilters.color = { in: colors, mode: Prisma.QueryMode.insensitive };
  }
  if (sizes.length > 0) {
    variantFilters.size = { in: sizes, mode: Prisma.QueryMode.insensitive };
  }
  if (colors.length > 0 || sizes.length > 0) {
    and.push({ variants: { some: variantFilters } });
  }

  if (query.availability === "out_of_stock") {
    and.push({ variants: { none: { isActive: true, stockQuantity: { gt: 0 } } } });
  } else if (query.availability === "in_stock" || query.inStock === "true" || query.inStock === "1") {
    and.push({ variants: { some: { isActive: true, stockQuantity: { gt: 0 } } } });
  } else if (query.availability === "low_stock") {
    and.push({
      variants: { some: { isActive: true, stockQuantity: { gt: 0, lte: 5 } } },
    });
  }

  return and.length > 0 ? { AND: and } : {};
}

export function buildProductOrderBy(
  sort: ProductQuery["sort"],
  q?: string,
): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case "price_asc":
      return [{ currentPrice: "asc" }, { id: "asc" }];
    case "price_desc":
      return [{ currentPrice: "desc" }, { id: "asc" }];
    case "best_selling":
      return [{ salesCount: "desc" }, { ratingAvg: "desc" }, { id: "asc" }];
    case "top_rated":
      return [{ ratingAvg: "desc" }, { ratingCount: "desc" }, { id: "asc" }];
    case "popular":
      return [{ viewCount: "desc" }, { salesCount: "desc" }, { id: "asc" }];
    case "newest":
    case "relevance":
    default:
      if (sort === "relevance" && q) {
        return [{ salesCount: "desc" }, { createdAt: "desc" }, { id: "asc" }];
      }
      return [{ createdAt: "desc" }, { id: "asc" }];
  }
}

export const publicProductVisibility: Prisma.ProductWhereInput = {
  OR: [
    { sellerId: null },
    { approvalStatus: "APPROVED", seller: { status: "APPROVED" } },
  ],
};

const listInclude = {
  images: { orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }] },
  brand: { select: { id: true, name: true, slug: true, logoUrl: true } },
  category: { select: { id: true, name: true, slug: true } },
  seller: { select: { id: true, businessName: true, slug: true } },
  variants: { where: { isActive: true }, orderBy: { id: "asc" as const } },
} satisfies Prisma.ProductInclude;

type ProductWithList = Prisma.ProductGetPayload<{ include: typeof listInclude }>;

export function serializeProductCard(product: ProductWithList) {
  const primary = product.images[0];
  const totalStock = product.variants.reduce((sum, v) => sum + v.stockQuantity, 0);
  const colors = Array.from(new Set(product.variants.map((v) => v.color).filter(Boolean)));
  const sizes = Array.from(new Set(product.variants.map((v) => v.size).filter(Boolean)));
  const price = Number(product.price);
  const discountPrice = product.discountPrice ? Number(product.discountPrice) : null;
  const currentPrice = Number(product.currentPrice);
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    price,
    discountPrice,
    currentPrice,
    discountPercent:
      discountPrice && discountPrice < price
        ? Math.round(((price - discountPrice) / price) * 100)
        : 0,
    currency: product.currency,
    status: product.status,
    isFeatured: product.isFeatured,
    ratingAvg: Number(product.ratingAvg),
    ratingCount: product.ratingCount,
    salesCount: product.salesCount,
    image: primary ? { url: primary.url, alt: primary.alt } : null,
    category: product.category,
    brand: product.brand,
    seller: product.sellerId ? product.seller : null,
    inStock: totalStock > 0,
    totalStock,
    availability: availabilityLabel(totalStock),
    colors,
    sizes,
    createdAt: product.createdAt,
  };
}

export type ProductCardData = ReturnType<typeof serializeProductCard>;

export async function listProducts(
  query: ProductQuery,
  options: { includeAllStatuses?: boolean } = {},
) {
  const where = await buildProductWhere(query, options);
  const orderBy = buildProductOrderBy(query.sort, query.q);
  const skip = (query.page - 1) * query.pageSize;

  const [items, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      include: listInclude,
      orderBy,
      skip,
      take: query.pageSize,
    }),
    prisma.product.count({ where }),
  ]);

  return {
    items: items.map(serializeProductCard),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      hasNext: skip + items.length < total,
      hasPrevious: query.page > 1,
    },
    sort: query.sort ?? "newest",
  };
}

const detailInclude = {
  images: { orderBy: [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }] },
  videos: true,
  brand: { select: { id: true, name: true, slug: true, logoUrl: true } },
  category: { select: { id: true, name: true, slug: true, parentId: true } },
  seller: {
    select: {
      id: true,
      businessName: true,
      slug: true,
      status: true,
      description: true,
      logoUrl: true,
    },
  },
  variants: { orderBy: { id: "asc" as const } },
  reviews: {
    where: { status: "APPROVED" as const },
    orderBy: [{ helpfulCount: "desc" as const }, { createdAt: "desc" as const }],
    take: 50,
    include: { user: { select: { fullName: true } } },
  },
} satisfies Prisma.ProductInclude;

export async function getProductBySlug(slug: string, options?: { admin?: boolean; viewerId?: string }) {
  const product = await prisma.product.findUnique({
    where: { slug },
    include: detailInclude,
  });
  if (
    !product ||
    (!options?.admin &&
      (product.status !== "ACTIVE" ||
        (product.sellerId !== null &&
          (product.approvalStatus !== "APPROVED" || product.seller?.status !== "APPROVED"))))
  ) {
    throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
  }

  if (!options?.admin) {
    prisma.product
      .update({ where: { id: product.id }, data: { viewCount: { increment: 1 } } })
      .catch(() => undefined);
  }

  const related = await prisma.product.findMany({
    where: {
      status: "ACTIVE",
      id: { not: product.id },
      AND: [
        publicProductVisibility,
        {
          OR: [
            { categoryId: product.categoryId },
            ...(product.brandId ? [{ brandId: product.brandId }] : []),
          ],
        },
      ],
    },
    include: listInclude,
    orderBy: [{ salesCount: "desc" }, { createdAt: "desc" }],
    take: 8,
  });

  const price = Number(product.price);
  const discountPrice = product.discountPrice ? Number(product.discountPrice) : null;
  const currentPrice = Number(product.currentPrice);
  const helpfulIds = new Set<string>();
  if (options?.viewerId && product.reviews.length > 0) {
    const votes = await prisma.reviewHelpful.findMany({
      where: { userId: options.viewerId, reviewId: { in: product.reviews.map((r) => r.id) } },
      select: { reviewId: true },
    });
    for (const vote of votes) helpfulIds.add(vote.reviewId);
  }
  const baseStock = product.variants
    .filter((v) => v.isActive)
    .reduce((sum, v) => sum + v.stockQuantity, 0);

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    sku: product.sku,
    description: product.description,
    metaTitle: product.metaTitle,
    metaDescription: product.metaDescription,
    price,
    discountPrice,
    currentPrice,
    discountPercent:
      discountPrice && discountPrice < price
        ? Math.round(((price - discountPrice) / price) * 100)
        : 0,
    currency: product.currency,
    status: product.status,
    isFeatured: product.isFeatured,
    weightGrams: product.weightGrams,
    dimensions: product.dimensions ?? null,
    specifications: product.specifications ?? null,
    ratingAvg: Number(product.ratingAvg),
    ratingCount: product.ratingCount,
    salesCount: product.salesCount,
    viewCount: product.viewCount,
    category: product.category,
    brand: product.brand,
    seller:
      product.sellerId && product.seller
        ? {
            id: product.seller.id,
            businessName: product.seller.businessName,
            slug: product.seller.slug,
            description: product.seller.description,
            logoUrl: product.seller.logoUrl,
          }
        : null,
    approvalStatus: product.approvalStatus,
    images: product.images,
    videos: product.videos,
    variants: product.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      title: v.title,
      size: v.size,
      color: v.color,
      model: v.model,
      material: v.material,
      storageCapacity: v.storageCapacity,
      price: Number(v.priceOverride ?? currentPrice),
      stockQuantity: v.stockQuantity,
      isActive: v.isActive,
      availability: availabilityLabel(v.stockQuantity),
      maxQuantity: maxPurchasableQuantity(v.stockQuantity),
    })),
    inStock: baseStock > 0,
    availability: availabilityLabel(baseStock),
    reviews: product.reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      author: r.user.fullName,
      images: r.images,
      videos: r.videos,
      helpfulCount: r.helpfulCount,
      helpfulByMe: helpfulIds.has(r.id),
      verifiedPurchase: r.verifiedPurchase,
      adminReply: r.adminReply,
      adminRepliedAt: r.adminRepliedAt,
      createdAt: r.createdAt,
    })),
    related: related.map(serializeProductCard),
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

export async function getHomepageSections() {
  const active = { status: "ACTIVE" as const, ...publicProductVisibility };

  // Fetch featured first so we can exclude those IDs from the other sections.
  const featuredFlagged = await prisma.product.findMany({
    where: { ...active, isFeatured: true },
    include: listInclude,
    orderBy: [{ createdAt: "desc" }],
    take: 24,
  });
  const featuredIds = featuredFlagged.map((p) => p.id);
  const notFeatured = featuredIds.length > 0 ? { id: { notIn: featuredIds } } : {};
  const featured =
    featuredFlagged.length >= 24
      ? featuredFlagged
      : [
          ...featuredFlagged,
          ...(await prisma.product.findMany({
            where: { ...active, ...notFeatured },
            include: listInclude,
            orderBy: [{ salesCount: "desc" }, { createdAt: "desc" }],
            take: 24 - featuredFlagged.length,
          })),
        ];

  const [
    newArrivals,
    bestSellers,
    discounted,
    popular,
    recommended,
    categories,
    brands,
    testimonials,
    faqs,
    settings,
  ] = await Promise.all([
    prisma.product.findMany({
      where: active,
      include: listInclude,
      orderBy: { createdAt: "desc" },
      take: 24,
    }),
    prisma.product.findMany({
      where: active,
      include: listInclude,
      orderBy: { salesCount: "desc" },
      take: 24,
    }),
    prisma.product.findMany({
      where: { ...active, discountPrice: { not: null } },
      include: listInclude,
      orderBy: [{ discountPrice: "asc" }, { createdAt: "desc" }],
      take: 24,
    }),
    prisma.product.findMany({
      where: active,
      include: listInclude,
      orderBy: [{ viewCount: "desc" }, { ratingAvg: "desc" }, { createdAt: "desc" }],
      take: 24,
    }),
    prisma.product.findMany({
      where: active,
      include: listInclude,
      orderBy: [{ ratingAvg: "desc" }, { ratingCount: "desc" }, { salesCount: "desc" }],
      take: 24,
    }),
    listCategoriesPublic(),
    prisma.brand.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: {
          select: { products: { where: { status: "ACTIVE", ...publicProductVisibility } } },
        },
      },
    }),
    prisma.review.findMany({
      where: { status: "APPROVED", rating: { gte: 4 } },
      orderBy: { createdAt: "desc" },
      take: 6,
      include: {
        user: { select: { fullName: true } },
        product: { select: { name: true, slug: true } },
      },
    }),
    prisma.faq.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      take: 8,
      select: { id: true, question: true, answer: true, category: true },
    }),
    import("@/lib/services/settings").then((m) => m.getSettings()).catch(() => null),
  ]);

  return {
    featured: featured.map(serializeProductCard),
    newArrivals: newArrivals.map(serializeProductCard),
    bestSellers: bestSellers.map(serializeProductCard),
    discounted: discounted.map(serializeProductCard),
    popular: popular.map(serializeProductCard),
    recommended: recommended.map(serializeProductCard),
    flashSale:
      settings?.flashSaleEnabled && settings.flashSaleEndsAt
        ? { title: settings.flashSaleTitle, endsAt: settings.flashSaleEndsAt, products: discounted.map(serializeProductCard) }
        : null,
    testimonials: testimonials.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      author: r.user.fullName,
      productName: r.product.name,
      productSlug: r.product.slug,
      createdAt: r.createdAt,
    })),
    faqs,
    categories: categories,
    brands: brands.map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      logoUrl: b.logoUrl,
      productCount: b._count.products,
    })),
  };
}

// ---------------------------------------------------------------- categories

export async function listCategoriesPublic() {
  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      _count: {
        select: { products: { where: { status: "ACTIVE", ...publicProductVisibility } } },
      },
    },
  });
  type Node = {
    id: string;
    name: string;
    slug: string;
    imageUrl: string | null;
    parentId: string | null;
    productCount: number;
    children: Node[];
  };
  const nodes = new Map<string, Node>();
  for (const c of categories) {
    nodes.set(c.id, {
      id: c.id,
      name: c.name,
      slug: c.slug,
      imageUrl: c.imageUrl,
      parentId: c.parentId,
      productCount: c._count.products,
      children: [],
    });
  }
  const roots: Node[] = [];
  for (const node of nodes.values()) {
    if (node.parentId && nodes.has(node.parentId)) {
      nodes.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const totalProducts = await prisma.product.count({
    where: { status: "ACTIVE", ...publicProductVisibility },
  });
  return { tree: roots, totalProducts, totalCategories: categories.length };
}

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slugSchema.optional(),
  imageUrl: z.union([z.literal(""), z.string().trim().url().max(500)]).optional(),
  metaTitle: z.string().trim().max(180).nullable().optional(),
  metaDescription: z.string().trim().max(320).nullable().optional(),
  parentId: z.string().trim().nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(10000).optional(),
});

export async function createCategory(input: z.infer<typeof categorySchema>) {
  const slug = input.slug ?? slugify(input.name);
  const existing = await prisma.category.findUnique({ where: { slug } });
  if (existing) throw new AppError("A category with this slug already exists", 409, "SLUG_IN_USE");
  if (input.parentId) {
    const parent = await prisma.category.findUnique({ where: { id: input.parentId } });
    if (!parent) throw new AppError("Parent category not found", 404, "CATEGORY_NOT_FOUND");
  }
  const created = await prisma.category.create({
    data: {
      name: input.name,
      slug,
      imageUrl: input.imageUrl || null,
      metaTitle: input.metaTitle || null,
      metaDescription: input.metaDescription || null,
      parentId: input.parentId || null,
      sortOrder: input.sortOrder ?? 0,
    },
  });
  invalidateCatalogCache();
  return created;
}

export const categoryUpdateSchema = categorySchema.partial();

export async function updateCategory(id: string, input: z.infer<typeof categoryUpdateSchema>) {
  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");

  if (input.parentId !== undefined && input.parentId !== null) {
    if (input.parentId === id) {
      throw new AppError("A category cannot be its own parent", 422, "CATEGORY_CYCLE");
    }
    let cursor: string | null = input.parentId;
    for (let depth = 0; cursor && depth < 50; depth += 1) {
      if (cursor === id) {
        throw new AppError("This would create a circular category hierarchy", 422, "CATEGORY_CYCLE");
      }
      const parent: { parentId: string | null } | null = await prisma.category.findUnique({
        where: { id: cursor },
        select: { parentId: true },
      });
      if (!parent) throw new AppError("Parent category not found", 404, "CATEGORY_NOT_FOUND");
      cursor = parent.parentId;
    }
  }
  if (input.slug && input.slug !== existing.slug) {
    const clash = await prisma.category.findUnique({ where: { slug: input.slug } });
    if (clash) throw new AppError("A category with this slug already exists", 409, "SLUG_IN_USE");
  }
  const updated = await prisma.category.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl || null } : {}),
      ...(input.metaTitle !== undefined ? { metaTitle: input.metaTitle || null } : {}),
      ...(input.metaDescription !== undefined
        ? { metaDescription: input.metaDescription || null }
        : {}),
      ...(input.parentId !== undefined ? { parentId: input.parentId || null } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    },
  });
  invalidateCatalogCache();
  return updated;
}

export async function deleteCategory(id: string) {
  const category = await prisma.category.findUnique({ where: { id } });
  if (!category) throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
  try {
    await prisma.category.delete({ where: { id } });
  } catch (err: unknown) {
    // Prisma foreign key / required relation error
    if (
      err instanceof Error &&
      "code" in err &&
      (err as { code: string }).code === "P2003"
    ) {
      throw new AppError(
        "Move or delete subcategories and products before deleting this category",
        409,
        "CATEGORY_HAS_DEPENDENTS",
      );
    }
    throw err;
  }
  invalidateCatalogCache();
  return { message: "Category deleted" };
}

// ---------------------------------------------------------------- brands

export const brandSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: slugSchema.optional(),
  logoUrl: z.union([z.literal(""), z.string().trim().url().max(500)]).optional(),
});

export async function listBrandsPublic() {
  const brands = await prisma.brand.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: { products: { where: { status: "ACTIVE", ...publicProductVisibility } } },
      },
    },
  });
  return brands.map((b) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    logoUrl: b.logoUrl,
    productCount: b._count.products,
  }));
}

export async function createBrand(input: z.infer<typeof brandSchema>) {
  const slug = input.slug ?? slugify(input.name);
  const existing = await prisma.brand.findUnique({ where: { slug } });
  if (existing) throw new AppError("A brand with this slug already exists", 409, "SLUG_IN_USE");
  const created = await prisma.brand.create({
    data: { name: input.name, slug, logoUrl: input.logoUrl || null },
  });
  invalidateCatalogCache();
  return created;
}

export const brandUpdateSchema = brandSchema.partial();

export async function updateBrand(id: string, input: z.infer<typeof brandUpdateSchema>) {
  const existing = await prisma.brand.findUnique({ where: { id } });
  if (!existing) throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  if (input.slug && input.slug !== existing.slug) {
    const clash = await prisma.brand.findUnique({ where: { slug: input.slug } });
    if (clash) throw new AppError("A brand with this slug already exists", 409, "SLUG_IN_USE");
  }
  const updated = await prisma.brand.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.slug !== undefined ? { slug: input.slug } : {}),
      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl || null } : {}),
    },
  });
  invalidateCatalogCache();
  return updated;
}

export async function deleteBrand(id: string) {
  const brand = await prisma.brand.findUnique({ where: { id } });
  if (!brand) throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  try {
    await prisma.brand.delete({ where: { id } });
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      "code" in err &&
      (err as { code: string }).code === "P2003"
    ) {
      throw new AppError(
        "Move or archive products before deleting this brand",
        409,
        "BRAND_HAS_PRODUCTS",
      );
    }
    throw err;
  }
  invalidateCatalogCache();
  return { message: "Brand deleted" };
}

// ---------------------------------------------------------------- admin products

const variantInputSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().min(1).max(60).optional(),
  title: z.string().trim().min(1).max(80).optional(),
  size: z.string().trim().max(40).optional().nullable(),
  color: z.string().trim().max(40).optional().nullable(),
  model: z.string().trim().max(60).optional().nullable(),
  material: z.string().trim().max(60).optional().nullable(),
  storageCapacity: z.string().trim().max(40).optional().nullable(),
  priceOverride: z.coerce.number().positive().nullable().optional(),
  stockQuantity: z.coerce.number().int().min(0).max(1_000_000).optional(),
  isActive: z.boolean().optional(),
});

const imageInputSchema = z.object({
  url: z.string().trim().url().max(1000),
  alt: z.string().trim().max(200).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isPrimary: z.boolean().optional(),
});

export const productCreateSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: slugSchema.optional(),
  sku: z.string().trim().min(2).max(60),
  description: z.string().trim().min(10, "Describe the product for shoppers").max(5000),
  metaTitle: z.string().trim().max(180).nullable().optional(),
  metaDescription: z.string().trim().max(320).nullable().optional(),
  categoryId: z.string().trim().min(1),
  brandId: z.string().trim().nullable().optional(),
  price: z.coerce.number().positive().max(1_000_000_000),
  discountPrice: z.coerce.number().positive().max(1_000_000_000).nullable().optional(),
  status: z.enum(["DRAFT", "ACTIVE", "INACTIVE", "ARCHIVED"]).optional().default("DRAFT"),
  isFeatured: z.boolean().optional().default(false),
  weightGrams: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
  dimensions: z
    .object({
      lengthCm: z.coerce.number().positive().optional(),
      widthCm: z.coerce.number().positive().optional(),
      heightCm: z.coerce.number().positive().optional(),
    })
    .nullable()
    .optional(),
  specifications: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .nullable()
    .optional(),
  images: z.array(imageInputSchema).max(12).optional().default([]),
  videos: z
    .array(z.object({ url: z.string().trim().url().max(1000), title: z.string().trim().max(120).optional() }))
    .max(6)
    .optional()
    .default([]),
  variants: z.array(variantInputSchema).max(50).optional().default([]),
});

export const productUpdateSchema = productCreateSchema.partial();

function assertDiscount(price: number, discountPrice: number | null | undefined) {
  if (discountPrice !== null && discountPrice !== undefined && discountPrice >= price) {
    throw new AppError("Discount price must be lower than the normal price", 422, "INVALID_DISCOUNT");
  }
}

export async function createProduct(input: z.infer<typeof productCreateSchema>) {
  assertDiscount(input.price, input.discountPrice);
  const slug = input.slug ?? (await uniqueSlug(slugify(input.name)));
  const sku = input.sku.toUpperCase();

  const [slugClash, skuClash] = await Promise.all([
    prisma.product.findUnique({ where: { slug }, select: { id: true } }),
    prisma.product.findUnique({ where: { sku }, select: { id: true } }),
  ]);
  if (slugClash) throw new AppError("A product with this slug already exists", 409, "SLUG_IN_USE");
  if (skuClash) throw new AppError("A product with this SKU already exists", 409, "SKU_IN_USE");

  const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
  if (!category) throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
  if (input.brandId) {
    const brand = await prisma.brand.findUnique({ where: { id: input.brandId } });
    if (!brand) throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  }

  const variants = input.variants.length > 0
    ? input.variants
    : [{ sku: `${sku}-DEFAULT`, title: "Default", stockQuantity: 0 }];

  const variantSkus = variants.map((v) => (v.sku ?? `${sku}-${v.title ?? "VAR"}`).toUpperCase());
  if (new Set(variantSkus).size !== variantSkus.length) {
    throw new AppError("Variant SKUs must be unique", 422, "DUPLICATE_VARIANT_SKU");
  }
  const existingVariants = await prisma.productVariant.findMany({
    where: { sku: { in: variantSkus } },
    select: { sku: true },
  });
  if (existingVariants.length > 0) {
    throw new AppError("A variant with this SKU already exists", 409, "SKU_IN_USE");
  }

  const currentPrice = input.discountPrice ?? input.price;
  const created = await prisma.product.create({
    data: {
      name: input.name,
      slug,
      sku,
      description: input.description,
      metaTitle: input.metaTitle || null,
      metaDescription: input.metaDescription || null,
      categoryId: input.categoryId,
      brandId: input.brandId || null,
      price: input.price,
      discountPrice: input.discountPrice ?? null,
      currentPrice,
      status: input.status,
      isFeatured: input.isFeatured,
      weightGrams: input.weightGrams ?? null,
      dimensions: (input.dimensions ?? undefined) as Prisma.InputJsonValue | undefined,
      specifications: (input.specifications ?? undefined) as Prisma.InputJsonValue | undefined,
      publishedAt: input.status === "ACTIVE" ? new Date() : null,
      images: {
        create: input.images.map((img, index) => ({
          url: img.url,
          alt: img.alt ?? null,
          sortOrder: img.sortOrder ?? index,
          isPrimary: img.isPrimary ?? index === 0,
        })),
      },
      videos: { create: input.videos.map((v) => ({ url: v.url, title: v.title ?? null })) },
      variants: {
        create: variants.map((v, index) => ({
          sku: variantSkus[index],
          title: v.title ?? "Default",
          size: v.size ?? null,
          color: v.color ?? null,
          model: v.model ?? null,
          material: v.material ?? null,
          storageCapacity: v.storageCapacity ?? null,
          priceOverride: v.priceOverride ?? null,
          stockQuantity: v.stockQuantity ?? 0,
          isActive: v.isActive ?? true,
        })),
      },
    },
    include: { images: true, variants: true, category: true, brand: true },
  });
  invalidateCatalogCache();
  return created;
}

export async function updateProduct(id: string, input: z.infer<typeof productUpdateSchema>) {
  const existing = await prisma.product.findUnique({
    where: { id },
    include: { variants: true, images: true },
  });
  if (!existing) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");

  const price = input.price ?? Number(existing.price);
  const discountPrice =
    input.discountPrice !== undefined
      ? input.discountPrice
      : existing.discountPrice
        ? Number(existing.discountPrice)
        : null;
  assertDiscount(price, discountPrice);

  if (input.slug && input.slug !== existing.slug) {
    const clash = await prisma.product.findUnique({ where: { slug: input.slug }, select: { id: true } });
    if (clash) throw new AppError("A product with this slug already exists", 409, "SLUG_IN_USE");
  }
  if (input.sku && input.sku.toUpperCase() !== existing.sku) {
    const clash = await prisma.product.findUnique({ where: { sku: input.sku.toUpperCase() }, select: { id: true } });
    if (clash) throw new AppError("A product with this SKU already exists", 409, "SKU_IN_USE");
  }
  if (input.categoryId) {
    const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!category) throw new AppError("Category not found", 404, "CATEGORY_NOT_FOUND");
  }
  if (input.brandId) {
    const brand = await prisma.brand.findUnique({ where: { id: input.brandId } });
    if (!brand) throw new AppError("Brand not found", 404, "BRAND_NOT_FOUND");
  }

  const data: Prisma.ProductUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.slug !== undefined) data.slug = input.slug;
  if (input.sku !== undefined) data.sku = input.sku.toUpperCase();
  if (input.description !== undefined) data.description = input.description;
  if (input.metaTitle !== undefined) data.metaTitle = input.metaTitle || null;
  if (input.metaDescription !== undefined) data.metaDescription = input.metaDescription || null;
  if (input.categoryId !== undefined) data.category = { connect: { id: input.categoryId } };
  if (input.brandId !== undefined) {
    data.brand = input.brandId ? { connect: { id: input.brandId } } : { disconnect: true };
  }
  if (input.price !== undefined) data.price = input.price;
  if (input.discountPrice !== undefined) data.discountPrice = input.discountPrice;
  data.currentPrice = discountPrice ?? price;
  if (input.status !== undefined) {
    data.status = input.status;
    if (input.status === "ACTIVE" && !existing.publishedAt) data.publishedAt = new Date();
  }
  if (input.isFeatured !== undefined) data.isFeatured = input.isFeatured;
  if (input.weightGrams !== undefined) data.weightGrams = input.weightGrams;
  if (input.dimensions !== undefined) {
    data.dimensions = (input.dimensions ?? Prisma.DbNull) as Prisma.InputJsonValue;
  }
  if (input.specifications !== undefined) {
    data.specifications = (input.specifications ?? Prisma.DbNull) as Prisma.InputJsonValue;
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.images) {
      await tx.productImage.deleteMany({ where: { productId: id } });
      await tx.productImage.createMany({
        data: input.images.map((img, index) => ({
          productId: id,
          url: img.url,
          alt: img.alt ?? null,
          sortOrder: img.sortOrder ?? index,
          isPrimary: img.isPrimary ?? index === 0,
        })),
      });
    }
    if (input.videos) {
      await tx.productVideo.deleteMany({ where: { productId: id } });
      await tx.productVideo.createMany({
        data: input.videos.map((v) => ({ productId: id, url: v.url, title: v.title ?? null })),
      });
    }
    if (input.variants) {
      for (const [index, variant] of input.variants.entries()) {
        if (variant.id) {
          const owned = existing.variants.find((v) => v.id === variant.id);
          if (!owned) throw new AppError("Variant does not belong to this product", 404, "VARIANT_NOT_FOUND");
          await tx.productVariant.update({
            where: { id: variant.id },
            data: {
              ...(variant.sku !== undefined ? { sku: variant.sku.toUpperCase() } : {}),
              ...(variant.title !== undefined ? { title: variant.title } : {}),
              ...(variant.size !== undefined ? { size: variant.size } : {}),
              ...(variant.color !== undefined ? { color: variant.color } : {}),
              ...(variant.model !== undefined ? { model: variant.model } : {}),
              ...(variant.material !== undefined ? { material: variant.material } : {}),
              ...(variant.storageCapacity !== undefined ? { storageCapacity: variant.storageCapacity } : {}),
              ...(variant.priceOverride !== undefined ? { priceOverride: variant.priceOverride } : {}),
              ...(variant.stockQuantity !== undefined ? { stockQuantity: variant.stockQuantity } : {}),
              ...(variant.isActive !== undefined ? { isActive: variant.isActive } : {}),
            },
          });
        } else {
          const sku = (variant.sku ?? `${(input.sku ?? existing.sku).toUpperCase()}-V${index + 1}-${randomBytes(2).toString("hex")}`).toUpperCase();
          const clash = await tx.productVariant.findUnique({ where: { sku }, select: { id: true } });
          if (clash) throw new AppError("A variant with this SKU already exists", 409, "SKU_IN_USE");
          await tx.productVariant.create({
            data: {
              productId: id,
              sku,
              title: variant.title ?? "Variant",
              size: variant.size ?? null,
              color: variant.color ?? null,
              model: variant.model ?? null,
              material: variant.material ?? null,
              storageCapacity: variant.storageCapacity ?? null,
              priceOverride: variant.priceOverride ?? null,
              stockQuantity: variant.stockQuantity ?? 0,
              isActive: variant.isActive ?? true,
            },
          });
        }
      }
    }
    return tx.product.update({
      where: { id },
      data,
      include: { images: true, videos: true, variants: true, category: true, brand: true },
    });
  });
  invalidateCatalogCache();
  const oldPrice = Number(existing.currentPrice);
  const newPrice = Number(updated.currentPrice);
  if (newPrice < oldPrice) {
    const { notifyWishlistPriceDrop } = await import("@/lib/services/wishlist");
    notifyWishlistPriceDrop(id, oldPrice, newPrice).catch(() => undefined);
  }
  for (const variant of input.variants ?? []) {
    if (!variant.id || variant.stockQuantity === undefined) continue;
    const before = existing.variants.find((v) => v.id === variant.id)?.stockQuantity ?? 0;
    if (before <= 0 && variant.stockQuantity > 0) {
      const { notifyWishlistBackInStock } = await import("@/lib/services/wishlist");
      notifyWishlistBackInStock(variant.id).catch(() => undefined);
    }
  }
  return updated;
}

export async function setProductStatus(id: string, status: ProductStatus) {
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
  const updated = await prisma.product.update({
    where: { id },
    data: {
      status,
      ...(status === "ACTIVE" && !existing.publishedAt ? { publishedAt: new Date() } : {}),
    },
    select: { id: true, name: true, sku: true, status: true },
  });
  invalidateCatalogCache();
  return updated;
}

export async function deleteProduct(id: string) {
  const existing = await prisma.product.findUnique({
    where: { id },
    include: { _count: { select: { reviews: true } } },
  });
  if (!existing) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
  // Historical order records will reference products in a later milestone; when
  // they exist we archive instead of deleting so past orders never break.
  await prisma.product.delete({ where: { id } });
  invalidateCatalogCache();
  return { message: "Product deleted" };
}

// ---------------------------------------------------------------- search suggestions

export async function searchSuggestions(q: string) {
  const term = q.trim();
  if (term.length < 2) return { products: [], categories: [], brands: [] };
  const contains = { contains: term, mode: Prisma.QueryMode.insensitive } as const;
  const [products, categories, brands] = await Promise.all([
    prisma.product.findMany({
      where: {
        status: "ACTIVE",
        AND: [publicProductVisibility, { OR: [{ name: contains }, { sku: contains }] }],
      },
      select: { name: true, slug: true, sku: true },
      take: 8,
      orderBy: { salesCount: "desc" },
    }),
    prisma.category.findMany({
      where: { name: contains },
      select: { name: true, slug: true },
      take: 4,
    }),
    prisma.brand.findMany({
      where: { name: contains },
      select: { name: true, slug: true },
      take: 4,
    }),
  ]);
  let productsOut = products;
  if (products.length < 4) {
    const fuzzyIds = await fuzzyProductIds(term);
    if (fuzzyIds.length > 0) {
      const fuzzyProducts = await prisma.product.findMany({
        where: { id: { in: fuzzyIds.slice(0, 8) }, status: "ACTIVE", ...publicProductVisibility },
        select: { name: true, slug: true, sku: true },
        take: 8,
      });
      const seen = new Set(products.map((p) => p.slug));
      productsOut = [...products, ...fuzzyProducts.filter((p) => !seen.has(p.slug))].slice(0, 8);
    }
  }
  return { products: productsOut, categories, brands };
}
