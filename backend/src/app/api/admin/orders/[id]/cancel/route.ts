import { handleError, ok, readJson } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { cancelOrder, cancelOrderSchema } from "@/lib/services/orders";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.ORDERS_MANAGE);
    const { id } = await context.params;
    const body = cancelOrderSchema.parse(await readJson(request));
    return ok(await cancelOrder(id, body, { userId: session.user.id, isStaff: true }));
  } catch (error) {
    return handleError(error);
  }
}
