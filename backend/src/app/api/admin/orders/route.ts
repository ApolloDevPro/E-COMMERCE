import { handleError, ok } from "@/lib/http";
import { requireAnyPermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { adminOrderQuerySchema, listOrdersAdmin } from "@/lib/services/orders";

export async function GET(request: Request) {
  try {
    await requireAnyPermission([PERMISSIONS.ORDERS_VIEW, PERMISSIONS.ORDERS_MANAGE]);
    const url = new URL(request.url);
    const query = adminOrderQuerySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listOrdersAdmin(query));
  } catch (error) {
    return handleError(error);
  }
}
