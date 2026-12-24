import { AppError, handleError, ok } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

const STAFF_PERMISSIONS = [
  "catalogue:manage",
  "users:manage",
  "roles:manage",
  "content:manage",
  "reports:view",
];

export async function GET() {
  try {
    const session = await requireUser();
    const isStaff = session.user.permissions.some((p) =>
      STAFF_PERMISSIONS.includes(p),
    );
    if (!isStaff) {
      throw new AppError("You do not have permission to view the admin dashboard", 403, "FORBIDDEN");
    }

    const now = new Date();
    const [
      statusGroups,
      featuredCount,
      discountedCount,
      totalCategories,
      totalBrands,
      userStatusGroups,
      banners,
      variants,
      topProducts,
      recentUsers,
      recentActivity,
    ] = await Promise.all([
      prisma.product.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.product.count({ where: { isFeatured: true } }),
      prisma.product.count({ where: { status: "ACTIVE", discountPrice: { not: null } } }),
      prisma.category.count(),
      prisma.brand.count(),
      prisma.user.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.banner.findMany({
        select: {
          isActive: true,
          startsAt: true,
          endsAt: true,
          impressionCount: true,
          clickCount: true,
        },
      }),
      prisma.productVariant.findMany({
        where: { isActive: true, stockQuantity: { lte: 5 } },
        orderBy: { stockQuantity: "asc" },
        take: 12,
        include: {
          product: {
            select: { id: true, name: true, slug: true, sku: true, status: true },
          },
        },
      }),
      prisma.product.findMany({
        where: { status: "ACTIVE" },
        orderBy: [{ salesCount: "desc" }, { viewCount: "desc" }],
        take: 6,
        select: {
          id: true,
          name: true,
          slug: true,
          sku: true,
          currentPrice: true,
          currency: true,
          salesCount: true,
          viewCount: true,
          isFeatured: true,
          images: {
            orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
            take: 1,
            select: { url: true },
          },
        },
      }),
      prisma.user.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
          createdAt: true,
          roles: { include: { role: { select: { code: true } } } },
        },
      }),
      prisma.auditLog.findMany({
        orderBy: { occurredAt: "desc" },
        take: 10,
        include: { user: { select: { fullName: true } } },
      }),
    ]);

    const productByStatus: Record<string, number> = {
      ACTIVE: 0,
      DRAFT: 0,
      INACTIVE: 0,
      ARCHIVED: 0,
    };
    let totalProducts = 0;
    for (const row of statusGroups) {
      productByStatus[row.status] = row._count._all;
      totalProducts += row._count._all;
    }

    let totalUsers = 0;
    let activeUsers = 0;
    let pendingUsers = 0;
    for (const row of userStatusGroups) {
      totalUsers += row._count._all;
      if (row.status === "ACTIVE") activeUsers = row._count._all;
      if (row.status === "PENDING_VERIFICATION") pendingUsers = row._count._all;
    }

    const activeBanners = banners.filter(
      (b) => b.isActive && b.startsAt <= now && b.endsAt >= now,
    ).length;
    const totalImpressions = banners.reduce((sum, b) => sum + b.impressionCount, 0);
    const totalClicks = banners.reduce((sum, b) => sum + b.clickCount, 0);

    const outOfStockCount = await prisma.productVariant.count({
      where: { isActive: true, stockQuantity: { lte: 0 } },
    });
    const lowStockCount = await prisma.productVariant.count({
      where: { isActive: true, stockQuantity: { gt: 0, lte: 5 } },
    });

    return ok({
      counts: {
        totalProducts,
        activeProducts: productByStatus.ACTIVE,
        draftProducts: productByStatus.DRAFT,
        inactiveProducts: productByStatus.INACTIVE,
        archivedProducts: productByStatus.ARCHIVED,
        featuredProducts: featuredCount,
        discountedProducts: discountedCount,
        totalCategories,
        totalBrands,
        totalUsers,
        activeUsers,
        pendingUsers,
        activeBanners,
        totalBanners: banners.length,
        totalImpressions,
        totalClicks,
      },
      inventory: {
        outOfStockCount,
        lowStockCount,
        alerts: variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          title: v.title,
          stockQuantity: v.stockQuantity,
          product: v.product,
        })),
      },
      topProducts: topProducts.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        currentPrice: Number(p.currentPrice),
        currency: p.currency,
        salesCount: p.salesCount,
        viewCount: p.viewCount,
        isFeatured: p.isFeatured,
        imageUrl: p.images[0]?.url ?? null,
      })),
      recentUsers: recentUsers.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        status: u.status,
        createdAt: u.createdAt,
        roles: u.roles.map((r) => r.role.code),
      })),
      recentActivity: recentActivity.map((log) => ({
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        actor: log.user?.fullName ?? "System",
        occurredAt: log.occurredAt,
      })),
    });
  } catch (error) {
    return handleError(error);
  }
}
