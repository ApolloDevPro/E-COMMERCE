import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  deleteDeliveryZone,
  deliveryZoneUpdateSchema,
  updateDeliveryZone,
} from "@/lib/services/delivery";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const { id } = await context.params;
    const body = deliveryZoneUpdateSchema.parse(await readJson(request));
    return ok(await updateDeliveryZone(id, body, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const { id } = await context.params;
    return ok(await deleteDeliveryZone(id, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
