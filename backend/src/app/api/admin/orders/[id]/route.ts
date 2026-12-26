import { handleError, ok, readJson } from "@/lib/http";
import { requireAnyPermission, requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import {
  getOrderForAdmin,
  updateOrderStatus,
  updateOrderStatusSchema,
} from "@/lib/services/orders";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    await requireAnyPermission([PERMISSIONS.ORDERS_VIEW, PERMISSIONS.ORDERS_MANAGE]);
    const { id } = await context.params;
    return ok(await getOrderForAdmin(id));
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.ORDERS_MANAGE);
    const { id } = await context.params;
    const body = updateOrderStatusSchema.parse(await readJson(request));
    return ok(await updateOrderStatus(id, body, { userId: session.user.id }));
  } catch (error) {
    return handleError(error);
  }
}
