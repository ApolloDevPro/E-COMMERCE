import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { listSellersAdmin, sellerListQuerySchema } from "@/lib/services/seller";

export async function GET(request: Request) {
  try {
    await requirePermission(PERMISSIONS.SELLERS_MANAGE);
    const url = new URL(request.url);
    const query = sellerListQuerySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listSellersAdmin(query));
  } catch (error) {
    return handleError(error);
  }
}
