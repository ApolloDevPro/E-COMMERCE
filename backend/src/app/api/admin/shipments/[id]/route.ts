import { handleError, ok, readJson } from "@/lib/http";
import { requireAnyPermission, requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  getShipment,
  shipmentStatusSchema,
  updateShipmentStatus,
} from "@/lib/services/delivery";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    await requireAnyPermission([
      PERMISSIONS.DELIVERIES_MANAGE,
      PERMISSIONS.ORDERS_VIEW,
      PERMISSIONS.ORDERS_MANAGE,
    ]);
    const { id } = await context.params;
    return ok(await getShipment(id));
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const { id } = await context.params;
    const body = shipmentStatusSchema.parse(await readJson(request));
    return ok(await updateShipmentStatus(id, body, { userId: session.user.id }));
  } catch (error) {
    return handleError(error);
  }
}
