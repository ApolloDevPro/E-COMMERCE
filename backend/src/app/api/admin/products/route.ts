import type { NextRequest } from "next/server";
import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  createProduct,
  listProducts,
  productCreateSchema,
  productQuerySchema,
} from "@/lib/services/catalog";
import { writeAudit } from "@/lib/audit";

export async function GET(request: NextRequest) {
  try {
    await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const params = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = productQuerySchema.parse(params);
    return ok(await listProducts(query, { includeAllStatuses: true }));
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const body = productCreateSchema.parse(await readJson(request));
    const product = await createProduct(body);
    await writeAudit({
      userId: context.user.id,
      action: "product_created",
      entityType: "Product",
      entityId: product.id,
      metadata: { sku: product.sku, status: product.status },
    });
    return ok(product, 201);
  } catch (error) {
    return handleError(error);
  }
}
