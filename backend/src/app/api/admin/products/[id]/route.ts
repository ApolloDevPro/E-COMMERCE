import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  deleteProduct,
  productUpdateSchema,
  updateProduct,
} from "@/lib/services/catalog";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/http";
import { writeAudit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        images: { orderBy: { sortOrder: "asc" } },
        videos: true,
        variants: { orderBy: { id: "asc" } },
        category: true,
        brand: true,
      },
    });
    if (!product) throw new AppError("Product not found", 404, "PRODUCT_NOT_FOUND");
    return ok(product);
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const body = productUpdateSchema.parse(await readJson(request));
    const product = await updateProduct(id, body);
    await writeAudit({
      userId: session.user.id,
      action: "product_updated",
      entityType: "Product",
      entityId: id,
      metadata: { fields: Object.keys(body) },
    });
    return ok(product);
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const { id } = await context.params;
    const result = await deleteProduct(id);
    await writeAudit({
      userId: session.user.id,
      action: "product_deleted",
      entityType: "Product",
      entityId: id,
    });
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
