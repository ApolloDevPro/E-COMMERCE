import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { adminSellerProductQuerySchema, listSellerProductsAdmin } from "@/lib/services/seller";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.CATALOGUE_MANAGE);
    const url = new URL(request.url);
    const query = adminSellerProductQuerySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listSellerProductsAdmin(query));
  } catch (error) {
    return handleError(error);
  }
}
