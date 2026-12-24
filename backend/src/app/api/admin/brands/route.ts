import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { brandSchema, createBrand } from "@/lib/services/catalog";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const brands = await prisma.brand.findMany({
      orderBy: { name: "asc" },
      include: { _count: { select: { products: true } } },
    });
    return ok(brands);
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const body = brandSchema.parse(await readJson(request));
    const brand = await createBrand(body);
    await writeAudit({
      userId: session.user.id,
      action: "brand_created",
      entityType: "Brand",
      entityId: brand.id,
    });
    return ok(brand, 201);
  } catch (error) {
    return handleError(error);
  }
}
