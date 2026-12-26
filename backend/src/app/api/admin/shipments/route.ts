import { handleError, ok } from "@/lib/http";
import { requireAnyPermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { listShipments, shipmentQuerySchema } from "@/lib/services/delivery";

export async function GET(request: Request) {
  try {
    await requireAnyPermission([
      PERMISSIONS.DELIVERIES_MANAGE,
      PERMISSIONS.ORDERS_VIEW,
      PERMISSIONS.ORDERS_MANAGE,
    ]);
    const url = new URL(request.url);
    const query = shipmentQuerySchema.parse(Object.fromEntries(url.searchParams));
    return ok(await listShipments(query));
  } catch (error) {
    return handleError(error);
  }
}
