import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  deleteDeliveryMethod,
  deliveryMethodUpdateSchema,
  updateDeliveryMethod,
} from "@/lib/services/delivery";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const { id } = await context.params;
    const body = deliveryMethodUpdateSchema.parse(await readJson(request));
    return ok(await updateDeliveryMethod(id, body, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.DELIVERIES_MANAGE);
    const { id } = await context.params;
    return ok(await deleteDeliveryMethod(id, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
