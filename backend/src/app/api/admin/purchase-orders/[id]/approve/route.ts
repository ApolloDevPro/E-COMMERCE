import { handleError, ok } from "@/lib/http";
import { requirePermission } from "@/lib/auth/session";
import { PERMISSIONS } from "@/lib/auth/rbac";
import { approvePurchaseOrder } from "@/lib/services/inventory";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Ctx) {
  try {
    const session = await requirePermission(PERMISSIONS.INVENTORY_MANAGE);
    const { id } = await context.params;
    return ok(await approvePurchaseOrder(id, session.user.id));
  } catch (error) {
    return handleError(error);
  }
}
